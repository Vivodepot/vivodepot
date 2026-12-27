'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   produkt-text-erzeugen.js — der fs-freie Backschritt, ausgelagert (Auftrag
   „den letzten Bauabschnitt zusammenführen", 12.09.2026)
   ────────────────────────────────────────────────────────────────────────────
   DIESE DATEI WIRD BYTE-FÜR-BYTE (der Abschnitt zwischen den beiden PRODUKT_TEXT_ERZEUGEN-
   Markern unten) IN DEN SCHWESTERREPO KOPIERT (vivodepot-download-gateway, `src/
   produkt-text-erzeugen.js`) — der Worker bündelt beim Deploy nur seinen eigenen Baum, kann
   also nichts von hier zur Laufzeit lesen (dieselbe Begründung, mit der U2-ADR-405 eine
   Ableitung fürs Rezeptbuch verworfen hat). EINE KOPIERTE FUNKTION, DIE STILL VOM ORIGINAL
   ABWEICHT, IST GEFÄHRLICHER ALS EINE KOPIERTE DATENLISTE — sie baut Produkte, die niemand
   geprüft hat. Darum: eine gepinnte Prüfsumme über GENAU DEN MARKIERTEN ABSCHNITT, wortgleich
   in BEIDEN Repositorien gehalten (`tools/lib/produkt-text-erzeugen-pruefsumme.js` hier,
   `tools/lib/produkt-text-erzeugen-pruefsumme.js` dort — U2-ADR-406).

   WARUM AUSGELAGERT, NICHT NUR MARKIERT INNERHALB VON produkt-konfektionieren.js: der
   restliche Teil dieser Datei (CLI, `main()`, `vorbedingungenPruefen`, alles was `node:fs`
   braucht) hat KEINE Entsprechung im Worker und darf nicht mitkopiert werden — eine eigene
   Datei macht die Grenze baulich sichtbar, nicht nur behauptet. `produkt-konfektionieren.js`
   requiret diese Datei jetzt, statt die Funktionen selbst zu definieren — reine Verschiebung,
   keine Verhaltensänderung (geprüft: die volle Suite bleibt grün). */

/* ==PRODUKT_TEXT_ERZEUGEN:BEGIN== */
/* Reihenfolge dieses Arrays ist für das BACKEN selbst irrelevant (jede Region wird unabhängig
   per Marker-Suche ersetzt) — die tatsächlich scharfe Reihenfolge (Bereich VOR Logikmodul, s.
   Kern-Kommentar an _alleModulRegisterAusDepotAnmelden im Kern) ist zur LAUFZEIT im Kern
   verdrahtet, nicht hier. */
const AB_WERK_REGIONEN = Object.freeze([
  {
    // Das Vor-Depot-Sprachangebot (U2-ADR-428): eine Liste textsatz-förmiger Module unter eigenem modulTyp, damit sie kein Produkt-Sprachmodul sind.
    modulTyp: 'sprachangebot',
    kennung: 'AB_WERK_SPRACHANGEBOT_QUELLEN',
    begin: '/* AB_WERK_SPRACHANGEBOT_QUELLEN:BEGIN */',
    ende: '/* AB_WERK_SPRACHANGEBOT_QUELLEN:END */',
    nativerWert: 'Object.freeze([])',
  },
  {
    // Die Texte eines Rechtsraums je Sprache (03.12.2026): Name, Rechtsformen, Hinweise und Lebenslagen-Texte im Schlüsselraum
    // `rechtsraum:<CODE>…`. Eine Liste, je Rechtsraum und Sprache ein Modul; sie ergänzt das Sprachfach und überschreibt nie einen Text.
    modulTyp: 'rechtsraumTextsatz',
    kennung: 'AB_WERK_RECHTSRAUM_TEXTSATZ',
    begin: '/* AB_WERK_RECHTSRAUM_TEXTSATZ:BEGIN */',
    ende: '/* AB_WERK_RECHTSRAUM_TEXTSATZ:END */',
    nativerWert: 'Object.freeze([])',
  },
  {
    modulTyp: 'textsatz',
    kennung: 'AB_WERK_SPRACHE_PRODUKT',
    begin: '/* AB_WERK_SPRACHE_PRODUKT:BEGIN */',
    ende: '/* AB_WERK_SPRACHE_PRODUKT:END */',
    nativerWert: 'null',
  },
  {
    // Amtliche Vorlagen ohne Hinweis (16.10.2026, AUSGABE-AKTIVE-INHALTE-UNGEPRUEFT): sha256 und Quelle amtlicher Dateien, die beim
    // Weitergeben keinen Hinweis auf aktive Inhalte bekommen — genau ein Modul, das Gerüst trägt keines.
    modulTyp: 'amtlicheVorlagen',
    kennung: 'AB_WERK_AMTLICHE_VORLAGEN',
    begin: '/* AB_WERK_AMTLICHE_VORLAGEN:BEGIN */',
    ende: '/* AB_WERK_AMTLICHE_VORLAGEN:END */',
    nativerWert: 'null',
  },
  {
    // IPS-Begleittext: die festen Sätze des FHIR-IPS-Exports je Exportsprache — genau ein Modul, wie textsatz.
    modulTyp: 'ips-begleittext',
    kennung: 'AB_WERK_BEGLEITTEXT',
    begin: '/* AB_WERK_BEGLEITTEXT:BEGIN */',
    ende: '/* AB_WERK_BEGLEITTEXT:END */',
    nativerWert: 'null',
    earlier: 'AB_WERK_IPS_BEGLEITTEXT',   // the name in every kernel delivered before 2026-12-23
  },
  {
    // Prüfmodule (02.12.2026, Neuschnitt FHIR-Prüfer): die Regeln, gegen die der Kern ein Dokument prüft, je Standard und Fassung
    // ein Datenmodul mit seiner Prüfer-Art (etwa fhir-struktur@1). Liste: mehrere Module nebeneinander; das Gerüst trägt keines.
    modulTyp: 'pruefmodul',
    kennung: 'AB_WERK_PRUEFMODUL_QUELLEN',
    begin: '/* AB_WERK_PRUEFMODUL_QUELLEN:BEGIN */',
    ende: '/* AB_WERK_PRUEFMODUL_QUELLEN:END */',
    nativerWert: 'Object.freeze([])',
  },
  {
    // Format-Module ab Werk (05.12.2026, U2-ADR-530): Module der Art `format`, die das Rezept einschaltet (etwa eine Messreihe eines
    // Geräte-Exports). Liste: mehrere Module nebeneinander; das Gerüst trägt keines.
    modulTyp: 'format',
    kennung: 'AB_WERK_FORMATMODUL_QUELLEN',
    begin: '/* AB_WERK_FORMATMODUL_QUELLEN:BEGIN */',
    ende: '/* AB_WERK_FORMATMODUL_QUELLEN:END */',
    nativerWert: 'Object.freeze([])',
  },
  {
    // Kern raus, Klasse 5 (19.12.2026): die Formate und ihre Zuordnungstabellen als Format-Module (formatEintrag, formatZuordnung).
    // Listen; das Gerüst trägt keines. Der Kern liest sie in _formatListeBauen / _formatZuordnungBauen.
    modulTyp: 'formatEintrag',
    kennung: 'AB_WERK_FORMAT_EINTRAEGE',
    begin: '/* AB_WERK_FORMAT_EINTRAEGE:BEGIN */',
    ende: '/* AB_WERK_FORMAT_EINTRAEGE:END */',
    nativerWert: 'Object.freeze([])',
  },
  {
    modulTyp: 'formatZuordnung',
    kennung: 'AB_WERK_FORMAT_ZUORDNUNGEN',
    begin: '/* AB_WERK_FORMAT_ZUORDNUNGEN:BEGIN */',
    ende: '/* AB_WERK_FORMAT_ZUORDNUNGEN:END */',
    nativerWert: 'Object.freeze([])',
    dateien: ['vivodepot.html', 'vivodepot-lesen.html'],   // die Lese-App bekommt nur die Tabellen, die sie liest (leseTextErzeugen)
  },
  {
    // Inhalts-Module (22.12.2026, Entscheidung 19.12.2026): Statuskarten, Ereignis-Achse, Lese-Sichten, Leitfelder der Erkennung,
    // Umzugsgruppen (modulTyp `inhalt`). Liste; der Kern liest sie in inhaltAusModul. Nur der Produktbau füllt diese Region.
    modulTyp: 'inhalt',
    kennung: 'AB_WERK_INHALT_QUELLEN',
    begin: '/* AB_WERK_INHALT_QUELLEN:BEGIN */',
    ende: '/* AB_WERK_INHALT_QUELLEN:END */',
    nativerWert: 'Object.freeze([])',
    altKernOhnePlatz: true,   // ein ausgelieferter Kern davor trägt die Tabellen selbst
    dateien: ['vivodepot.html', 'vivodepot-lesen.html'],   // die Lese-App bekommt nur die Tabellen, die sie liest (leseTextErzeugen)
  },
  {
    // Notfallkarte und Zuschnitt (23.12.2026): die Inhalts-Module card-* stehen nicht bei den übrigen, sondern in einer eigenen
    // Region von Kern und Lese-App, alle oder keines. Eingesetzt wird nur, was notfallKarteErwartungSetzen vorgibt (_notfallKartePruefen).
    modulTyp: 'inhaltNotfallKarte',
    kennung: 'AB_WERK_CARD',
    begin: '/* AB_WERK_CARD:BEGIN */',
    ende: '/* AB_WERK_CARD:END */',
    nativerWert: 'Object.freeze([])',
    dateien: ['vivodepot.html', 'vivodepot-lesen.html'],
    altKernOhnePlatz: true,   // ein ausgelieferter Kern davor trägt die Listen selbst
  },
  {
    modulTyp: 'bereich',
    kennung: 'AB_WERK_BEREICH_QUELLEN',
    begin: '/* AB_WERK_BEREICH_QUELLEN:BEGIN */',
    ende: '/* AB_WERK_BEREICH_QUELLEN:END */',
    nativerWert: 'Object.freeze([])',
  },
  {
    modulTyp: 'logikModul',
    kennung: 'AB_WERK_LOGIK_MODUL_QUELLEN',
    begin: '/* AB_WERK_LOGIK_MODUL_QUELLEN:BEGIN */',
    ende: '/* AB_WERK_LOGIK_MODUL_QUELLEN:END */',
    nativerWert: 'Object.freeze([])',
  },
  {
    // Register-Ausbau (VDM1-Auftrag, 17.09.2026) — wörtlicher Spiegel von AB_WERK_LOGIK_MODUL_QUELLEN:
    // dieselbe Einlassweg-Prüfung (situationsModulPruefen), dieselbe Listenform, mehrere Quellen
    // dürfen nebeneinander bestehen. Kennung/Slot aus dem bestehenden achten EINLASS_REGISTER-
    // Eintrag ('situation'/situationsModule) übernommen, keine neue Prüfung erfunden.
    modulTyp: 'situation',
    kennung: 'AB_WERK_SITUATIONEN_QUELLEN',
    begin: '/* AB_WERK_SITUATIONEN_QUELLEN:BEGIN */',
    ende: '/* AB_WERK_SITUATIONEN_QUELLEN:END */',
    nativerWert: 'Object.freeze([])',
  },
  {
    // Register-Ausbau (VDM1-Auftrag, 17.09.2026) — wörtlicher Spiegel von AB_WERK_LOGIK_MODUL_QUELLEN/
    // AB_WERK_SITUATIONEN_QUELLEN: dieselbe Einlassweg-Prüfung (wizardsModulPruefen), dieselbe
    // Listenform. Kennung/Slot aus dem neunten EINLASS_REGISTER-Eintrag ('wizard'/wizardsModule)
    // übernommen. pvwiz/kiwiz laufen NICHT hierüber (U2-ADR-344/346, WIZARD_BUENDEL_VERBOTENE_IDS) —
    // dieselbe Grenze wie im nativen `buergermodulBuendelAnwenden`-Zweig.
    modulTyp: 'wizard',
    kennung: 'AB_WERK_WIZARD_QUELLEN',
    begin: '/* AB_WERK_WIZARD_QUELLEN:BEGIN */',
    ende: '/* AB_WERK_WIZARD_QUELLEN:END */',
    nativerWert: 'Object.freeze([])',
  },
  {
    modulTyp: 'bereichsErsatz',
    kennung: 'AB_WERK_BEREICHS_ERSATZ',
    begin: '/* AB_WERK_BEREICHS_ERSATZ:BEGIN */',
    ende: '/* AB_WERK_BEREICHS_ERSATZ:END */',
    bauform: 'zuweisung',
    ziel: 'BUERGERMODUL_BUENDEL.bereichsErsatz',
    nativerWert: 'null',
  },
  {
    modulTyp: 'vorlage',
    kennung: 'AB_WERK_VORLAGEN_QUELLEN',
    begin: '/* AB_WERK_VORLAGEN_QUELLEN:BEGIN */',
    ende: '/* AB_WERK_VORLAGEN_QUELLEN:END */',
    nativerWert: 'Object.freeze([])',
  },
  {
    // U2-ADR-NNN (19.09.2026, „Angehörigen-Blätter sind Template, kein Gerüst") — wörtlicher
    // Spiegel von 'situation'/AB_WERK_SITUATIONEN_QUELLEN: eine Listen-Region, mehrere Quellen
    // dürfen nebeneinander bestehen (Beispielfall aus der Produktentscheidung: mehrere Rechtsraum-Vorlagen + eine
    // Berufs-Vorlage in einem Produkt/Depot). Erstes Produkt, das hier etwas einbackt:
    // privat-de/pro-de mit tools/angehoerigen-vorlagen/vivodepot-angehoerigen-de.json.
    modulTyp: 'angehoerigenVorlage',
    kennung: 'AB_WERK_ANGEHOERIGEN_QUELLEN',
    begin: '/* AB_WERK_ANGEHOERIGEN_QUELLEN:BEGIN */',
    ende: '/* AB_WERK_ANGEHOERIGEN_QUELLEN:END */',
    nativerWert: 'Object.freeze([])',
  },
  {
    // Entscheidung 16.09.2026 (U2-ADR-398): die Bereiche aller Vivodepot-Produkte, in jedes
    // Produkt — dritte Quelle nach laufendem Produkt und Mitschrift (tools/vivodepot-bereiche-bekannt.json).
    modulTyp: 'bereicheBekannt',
    kennung: 'AB_WERK_BEREICHE_BEKANNT',
    begin: '/* AB_WERK_BEREICHE_BEKANNT:BEGIN */',
    ende: '/* AB_WERK_BEREICHE_BEKANNT:END */',
    nativerWert: 'null',
    // 18.12.2026 (Open Core): auch die Lese-App bekommt die bekannten Bereiche erst beim Bau aus dem Rezept, die Quelle trägt sie nicht.
    dateien: ['vivodepot.html', 'vivodepot-lesen.html'],
    // Eine ausgelieferte Lese-App vor dem 18.12.2026 trägt die Bereiche selbst und hat den Platz nicht: dort bleibt sie unverändert.
    altKernOhnePlatz: true,
  },
  {
    // 20.10.2026 (Fix b zu PRO-AUSSCHNITT-OHNE-BEREICHSDEFINITION): die Bereiche der Berufsmodule in Anzeigeform, in jedes
    // Produkt; der Kern speist sie ein wie eine Mitschrift aus einer Datei, nie ab Werk (aus einem Ordner, der nicht hinausgeht; öffentlich fehlt die Datei).
    modulTyp: 'bereicheBenennen',
    kennung: 'AB_WERK_BEREICHE_BENENNEN',
    begin: '/* AB_WERK_BEREICHE_BENENNEN:BEGIN */',
    ende: '/* AB_WERK_BEREICHE_BENENNEN:END */',
    nativerWert: 'null',
  },
  {
    // Feld-Umzüge (16.12.2026, Kern ohne Inhalte): die Tabelle der Umzüge zwischen Bereichen kommt aus dem Modul des Rezepts
    // (modulTyp feldUmzuege, je Rezept ein oder zwei Module: das gemeinsame und das der Pro-Bereiche). Kern und Lese-App lesen sie.
    modulTyp: 'feldUmzuege',
    kennung: 'AB_WERK_FELD_UMZUEGE',
    begin: '/* AB_WERK_FELD_UMZUEGE:BEGIN */',
    ende: '/* AB_WERK_FELD_UMZUEGE:END */',
    nativerWert: '[]',
    dateien: ['vivodepot.html', 'vivodepot-lesen.html'],
    // Ein ausgelieferter Kern vor dem 16.12.2026 trägt die Tabelle selbst und hat den Platz nicht: dort bleibt er unverändert.
    altKernOhnePlatz: true,
  },
  {
    // Hilfe-Themen (19.12.2026, Kern ohne Inhalte): welche Themen es gibt, Reihenfolge, Abschnittszahl und Bedingung, dazu die Fragen der
    // Lese-App (modulTyp hilfeThemen, je Rezept ein oder zwei Module: das gemeinsame und das der Pro-Rezepte). Texte im Textsatz.
    modulTyp: 'hilfeThemen',
    kennung: 'AB_WERK_HILFE_THEMEN',
    begin: '/* AB_WERK_HILFE_THEMEN:BEGIN */',
    ende: '/* AB_WERK_HILFE_THEMEN:END */',
    nativerWert: '[]',
    dateien: ['vivodepot.html', 'vivodepot-lesen.html'],
    altKernOhnePlatz: true,   // ein ausgelieferter Kern davor trägt die Liste selbst
  },
  {
    // Bedingungskatalog (22.12.2026, Entscheidung 19.12.2026): das Vokabular der Bedingungen einer Herausgabe aus dem Modul des Rezepts.
    // Genau eines; das Gerüst trägt keines. Der Kern prüft es zur Lesezeit wie einen eingelassenen Katalog (bedingungskatalog()).
    modulTyp: 'bedingungskatalog',
    kennung: 'AB_WERK_BEDINGUNGSKATALOG',
    begin: '/* AB_WERK_BEDINGUNGSKATALOG:BEGIN */',
    ende: '/* AB_WERK_BEDINGUNGSKATALOG:END */',
    nativerWert: 'null',
    altKernOhnePlatz: true,   // ein ausgelieferter Kern davor trägt den Katalog selbst
  },
  {
    // Die Textsätze der Lese-App (23.12.2026), je Sprache ein Modul, eine Liste; der Platz steht nur in der Lese-App.
    modulTyp: 'textsatz-lese-app',
    kennung: 'AB_WERK_TEXTSATZ_LESE_APP',
    begin: '/* AB_WERK_TEXTSATZ_LESE_APP:BEGIN */',
    ende: '/* AB_WERK_TEXTSATZ_LESE_APP:END */',
    nativerWert: '[]',
    dateien: ['vivodepot-lesen.html'],
    altKernOhnePlatz: true,   // eine ausgelieferte Lese-App davor trägt ihre Sätze selbst
  },
  {
    // Das Aussehen der Lese-App (23.12.2026), genau ein Modul; gebaut von tools/lesen-formate-backen.js.
    modulTyp: 'erscheinungsbild-lese-app',
    kennung: 'AB_WERK_ERSCHEINUNGSBILD_LESE_APP',
    begin: '/* AB_WERK_ERSCHEINUNGSBILD_LESE_APP:BEGIN */',
    ende: '/* AB_WERK_ERSCHEINUNGSBILD_LESE_APP:END */',
    nativerWert: 'null',
    dateien: ['vivodepot-lesen.html'],
    altKernOhnePlatz: true,   // eine ausgelieferte Lese-App davor trägt ihren Stil selbst
  },
  {
    modulTyp: 'branding',
    kennung: 'AB_WERK_BRANDING_PRODUKT',
    begin: '/* AB_WERK_BRANDING_PRODUKT:BEGIN */',
    ende: '/* AB_WERK_BRANDING_PRODUKT:END */',
    nativerWert: 'null',
    // Lese-App je Rezept (04.12.2026): der Platz steht auch in der Lese-App; sie liest Name und Domain daraus.
    dateien: ['vivodepot.html', 'vivodepot-lesen.html'],
  },
  {
    modulTyp: 'rechtsraum',
    kennung: 'AB_WERK_RECHTSRAUM_PRODUKT',
    begin: '/* AB_WERK_RECHTSRAUM_PRODUKT:BEGIN */',
    ende: '/* AB_WERK_RECHTSRAUM_PRODUKT:END */',
    nativerWert: '[]',
  },
  /* U2-ADR-345 (17.09.2026, DoD-Register-Umbau) — Dokumentmodule (PV/KI/Vollmacht/Betreuung)
     und Standardvorlagen verlassen den nativen Kern wie zuvor Bereich/Logikmodul/Vorlage. Kein
     Fremdmodul-Einlassweg vorhanden (EINLASS_REGISTER kennt keinen 'dokumentModul'/
     'standardVorlage'-Typ, gemessen) — beide Regionen sind reine Ab-Werk-Saat, kein Docking.
     LISTEN-Typ wie bereich/logikModul/vorlage (nicht 'zuweisung'): mehrere Dateien mit
     demselben modulTyp duerfen nebeneinander bestehen, jede traegt ihre eigenen Schluessel
     (patientenverfuegung/ki-verfuegung/...); der Merge zu EINEM flachen Namensraum passiert
     nicht hier (reines Text-Splicing), sondern zur Laufzeit im Kern — wortgleicher Spiegel des
     Musters, das Situationen/Wizards fuer denselben Fall etabliert haben. */
  {
    modulTyp: 'dokumentModul',
    kennung: 'AB_WERK_DOKUMENT_MODULE',
    begin: '/* AB_WERK_DOKUMENT_MODULE:BEGIN */',
    ende: '/* AB_WERK_DOKUMENT_MODULE:END */',
    nativerWert: 'Object.freeze([])',
  },
  {
    // The texts of the documents and the envelopes of their assistants (24.12.2026, before: two regions with one object each). A list: every file
    // brings { modulTyp, dokumente: { <name>: … }, korpusWizard } and may stand beside others, official wording in one file, own wording in another
    // (U2-ADR-507). The kernel merges them at start (_documentTextsAbWerk). No way in for a foreign module: EINLASS_REGISTER knows no such kind.
    modulTyp: 'dokumente',
    kennung: 'AB_WERK_DOKUMENTE',
    begin: '/* AB_WERK_DOKUMENTE:BEGIN */',
    ende: '/* AB_WERK_DOKUMENTE:END */',
    nativerWert: 'Object.freeze([])',
    // Every kernel delivered before 2026-12-24 has two places, one object each: the official wording, and the own wording under its own name.
    earlier: [
      { kennung: 'AB_WERK_DOKUMENTE_DE', of: (files) => files.find((m) => m.dokumente && !m.dokumente.kiKorpus) },
      { kennung: 'AB_WERK_KI_KORPUS', of: (files) => {
        const file = files.find((m) => m.kiKorpus || m.dokumente.kiKorpus);
        if (!file || file.kiKorpus) return file;   // a recipe of that time brings the object as it stood in the kernel
        const { dokumente, ...head } = file;
        return { ...head, modulTyp: 'kiKorpus', kiKorpus: dokumente.kiKorpus };
      } },
    ],
  },
  {
    modulTyp: 'standardVorlage',
    kennung: 'AB_WERK_STANDARD_VORLAGEN',
    begin: '/* AB_WERK_STANDARD_VORLAGEN:BEGIN */',
    ende: '/* AB_WERK_STANDARD_VORLAGEN:END */',
    nativerWert: 'Object.freeze([])',
  },
  {
    // Gerüst-Schnitt S7 (21.09.2026): die vollen Definitionen der dreizehn nativen Bereiche (Grundlage der RUHENDEN Bereiche, B12)
    // stehen nicht mehr im Gerüst, sondern in tools/bereiche-nativ-katalog-modul.json. EINE Datei, EIN Objekt (kein Listen-Typ):
    // { modulTyp, ..., bereiche: { <id>: <Definition> } }, der Kern liest .bereiche. Nativer Wert null.
    modulTyp: 'bereicheNativ',
    kennung: 'BEREICHE_NATIV_KATALOG',
    begin: '/* BEREICHE_NATIV_KATALOG:BEGIN */',
    ende: '/* BEREICHE_NATIV_KATALOG:END */',
    nativerWert: 'null',
  },  {
    // Gerüst-Schnitt S9 (22.09.2026, Zielkonflikt Paragraphen-Schnitt/Gerüst-Wächter): der Lebenslagen-Katalog (29 Lagen)
    // stand seit T5 direkt im Kern, nicht mehr — jetzt tools/lebenslagen-katalog-modul.json. EIN Objekt (kein Listen-Typ,
    // dieselbe Bauart wie BEREICHE_NATIV_KATALOG direkt darüber): { modulTyp, ..., bausteine: [ <Lage>, ... ] }, der Kern
    // liest .bausteine (Konstante BAUSTEINE, unverändert benannt). Produktunabhängig, byte-gleich in allen vier Produkten.
    modulTyp: 'lebenslagen',
    kennung: 'LEBENSLAGEN_KATALOG',
    begin: '/* LEBENSLAGEN_KATALOG:BEGIN */',
    ende: '/* LEBENSLAGEN_KATALOG:END */',
    nativerWert: 'null',
  },
  {
    // Das Erscheinungsbild (U2-ADR-473 Nachtrag, v894, 02.10.2026): seit v894 trägt das Gerüst keine Erscheinungswerte
    // mehr; sie kommen als Rezept-Zutat `erscheinungsbildModul` (Quelle tools/erscheinung/heute.css). EIN Objekt
    // { modulTyp, id, basis, hochkontrast, dunkel }. Vor dem Backen geprüft gegen die Regeln DESSELBEN Kerns
    // (_erscheinungsbildPruefen, s. produktTextErzeugen) — ein Verstoß baut kein Produkt.
    modulTyp: 'erscheinungsbild',
    kennung: 'AB_WERK_ERSCHEINUNGSBILD_PRODUKT',
    begin: '/* AB_WERK_ERSCHEINUNGSBILD_PRODUKT:BEGIN */',
    ende: '/* AB_WERK_ERSCHEINUNGSBILD_PRODUKT:END */',
    nativerWert: 'null',
    dateien: ['vivodepot.html', 'vivodepot-lesen.html'],   // die Lese-App bekommt davon nur die Schriften (erscheinungsbildNurSchriften)
  },
]);

/* A region that was renamed carries its earlier name (`earlier`). A delivered kernel with that name is filled in the place it has. */
function _regionAsNamedIn(text, region) {
  if (typeof region.earlier !== 'string' || text.includes(region.begin)) return region;
  const begin = '/* ' + region.earlier + ':BEGIN */';
  return text.includes(begin) ? { ...region, kennung: region.earlier, begin, ende: '/* ' + region.earlier + ':END */' } : region;
}
function _regionSpanne(quelle, region, datei) {
  const a = quelle.indexOf(region.begin);
  const b = quelle.indexOf(region.ende);
  if (a < 0 || b < 0 || b < a) {
    throw new Error('Ab-Werk-Region ' + region.kennung + ' fehlt/beschädigt in ' + datei + ' — Kern-Marker verschoben? Nicht raten, nachsehen.');
  }
  return { innenStart: a + region.begin.length, innenEnde: b, aussenEnde: b + region.ende.length };
}

// Der linksseitige Bezeichner zwischen den Markern — `const <kennung>` normalerweise, bei
// `bauform: 'zuweisung'` stattdessen das benannte `ziel` (eine bereits bestehende Eigenschaft,
// kein neuer Bezeichner). Beide Formen sind GENAU EIN Statement, keine Logik dazwischen.
function _regionLinksseite(region) {
  return region.bauform === 'zuweisung' ? region.ziel : ('const ' + region.kennung);
}

// NUR ein `<Linksseite> = <Literal>;` zwischen den Markern zugelassen — der Beleg, dass das
// Einbacken Nutzlast trägt, keine Logik (Auflage, 08.09.2026).
function _regionIstReineNutzlast(innenText, region) {
  const links = _regionLinksseite(region).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const muster = new RegExp('^\\s*' + links + ' = (null|Object\\.freeze\\(\\[[\\s\\S]*\\]\\)|\\{[\\s\\S]*\\}|\\[[\\s\\S]*\\]|"[^"]*"|-?\\d+(\\.\\d+)?|true|false);\\s*$');
  return muster.test(innenText);
}

// The payload of a region stands inside a script element. A text of a module with a script tag or a comment opener must not leave it; the
// value stays the same, only its notation changes.
function _jsonInScript(value) { return JSON.stringify(value).replace(/<(?=\/?script|!--)/gi, '\\u003c'); }

function _regionNutzlastSetzen(quelle, region, wert, datei) {
  const { innenStart, innenEnde } = _regionSpanne(quelle, region, datei);
  const neuerInnenText = '\n' + _regionLinksseite(region) + ' = ' + _jsonInScript(wert) + ';\n';
  if (!_regionIstReineNutzlast(neuerInnenText, region)) {
    throw new Error('Region ' + region.kennung + ': gebackener Inhalt ist keine reine Nutzlast — nicht geschrieben.');
  }
  return quelle.slice(0, innenStart) + neuerInnenText + quelle.slice(innenEnde);
}

/* U2-ADR-507 (Nachtrag 29.10.2026) — die Bauplan-Ergänzung eines Rechtsraum-Moduls. Der mehrschrittige Bauplan eines Instruments
   (typen.<typ>.bauplan) kann in einer eigenen Moduldatei stehen (modulTyp 'rechtsraumBauplan', { rechtsraum, typen: { <typ>:
   { bauplan } } }), wenn er nicht mit dem Rechtsraum-Modul veröffentlicht wird. Sie hat keine eigene Region: hier, vor dem
   Einbacken, wird ihr Bauplan in eine Kopie des Rechtsraum-Moduls desselben Codes eingesetzt, das dann wie jedes Rechtsraum-Modul
   in AB_WERK_RECHTSRAUM_PRODUKT steht. Der Kern liest den Bauplan nur dort. Es wirft: eine Ergänzung ohne Rechtsraum-Modul ihres
   Codes, ein Typ, den das Rechtsraum-Modul nicht kennt, ein Bauplan, der dort schon gesetzt ist (zwei Quellen), und ein leerer
   Bauplan. `bauplanOffen` nennt jeden Typ, dessen Bauplan nach dem Einsetzen noch null ist; der Aufrufer meldet ihn, damit ein
   Produkt ohne Ergänzung nicht still ohne Schritte gebaut wird. */
function _rechtsraumBauplanEinsetzen(module) {
  const istErgaenzung = (m) => !!(m && m.roh && m.roh.modulTyp === 'rechtsraumBauplan');
  const ergaenzungen = module.filter(istErgaenzung);
  const rest = module.filter((m) => !istErgaenzung(m))
    .map((m) => (m && m.roh && m.roh.modulTyp === 'rechtsraum' && ergaenzungen.length) ? Object.assign({}, m, { roh: JSON.parse(JSON.stringify(m.roh)) }) : m);
  for (const e of ergaenzungen) {
    const ziel = rest.find((m) => m && m.roh && m.roh.modulTyp === 'rechtsraum' && m.roh.rechtsraum === e.roh.rechtsraum);
    if (!ziel) throw new Error('Bauplan-Ergänzung ' + e.basisname + ': kein Rechtsraum-Modul „' + e.roh.rechtsraum + '" im Rezept.');
    const typen = (e.roh.typen && typeof e.roh.typen === 'object') ? e.roh.typen : {};
    if (!Object.keys(typen).length) throw new Error('Bauplan-Ergänzung ' + e.basisname + ': trägt keinen Typ.');
    for (const typ of Object.keys(typen)) {
      const eintrag = ziel.roh.typen && ziel.roh.typen[typ];
      if (!eintrag || typeof eintrag !== 'object') throw new Error('Bauplan-Ergänzung ' + e.basisname + ': Typ „' + typ + '" ist im Rechtsraum-Modul „' + e.roh.rechtsraum + '" unbekannt.');
      if (eintrag.bauplan !== undefined && eintrag.bauplan !== null) throw new Error('Bauplan-Ergänzung ' + e.basisname + ': Typ „' + typ + '" trägt schon einen Bauplan — zwei Quellen.');
      const bauplan = typen[typ] && typen[typ].bauplan;
      if (!Array.isArray(bauplan) || !bauplan.length) throw new Error('Bauplan-Ergänzung ' + e.basisname + ': Typ „' + typ + '" ohne Schritte.');
      eintrag.bauplan = bauplan;
    }
  }
  const bauplanOffen = [];
  for (const m of rest) {
    if (!m || !m.roh || m.roh.modulTyp !== 'rechtsraum' || !m.roh.typen) continue;
    for (const typ of Object.keys(m.roh.typen)) if (m.roh.typen[typ] && m.roh.typen[typ].bauplan === null) bauplanOffen.push(m.roh.rechtsraum + '/' + typ);
  }
  return { module: rest, ergaenzungen: ergaenzungen.map((e) => e.basisname), bauplanOffen };
}

/* Klassifiziert ein BEREITS GEPARSTES Modul-Objekt gegen seinen eigenen, deklarierten `modulTyp`
   (nicht über Array-Position) — reine Objekt-Prüfung, kein `fs`. */
function _asReadToday(roh) {
  if (roh.modulTyp !== 'kiKorpus') return roh;
  const { kiKorpus, ...head } = roh;
  return { ...head, modulTyp: 'dokumente', dokumente: { kiKorpus } };
}
function _unsigniertesModulKlassifizieren(roh, basisname) {
  // Die Bauplan-Ergänzung hat keine eigene Region; `_rechtsraumBauplanEinsetzen` setzt sie vor dem Einbacken ins Rechtsraum-Modul ein.
  if (roh.modulTyp === 'rechtsraumBauplan') return { region: null, roh, basisname };
  // Die App-Angaben stehen im Kopf der Datei, nicht in einer Region des Skripts; `_appAngabenAufText` setzt sie ein.
  if (roh.modulTyp === APP_ANGABEN_TYP) return { region: null, roh, basisname };
  // Der Grundstil hat keine Skript-Region; `_grundstilAufText` setzt ihn in die beiden Stilelemente ein.
  if (roh.modulTyp === 'grundstil') return { region: null, roh, basisname };
  // A recipe up to v1113 names the own wording with a kind of its own; a recipe of today never writes it. The file stays as it was delivered, however often
  // it is read: the list of ingredients names its kind, a kernel of that time gets it byte for byte. Only the place of today reads it as document texts.
  if (roh.modulTyp === 'kiKorpus') return { region: AB_WERK_REGIONEN.find((r) => r.modulTyp === 'dokumente'), roh, basisname };
  const typ = roh.modulTyp === 'inhalt' && String(roh.inhalt).startsWith('card-') ? 'inhaltNotfallKarte' : roh.modulTyp;
  const region = AB_WERK_REGIONEN.find((r) => r.modulTyp === typ);
  if (!region) throw new Error('Unbekannter modulTyp „' + roh.modulTyp + '" in ' + basisname + ' — keine Ab-Werk-Region dafür definiert.');
  return { region, roh, basisname };
}

/* DER BACKSCHRITT SELBST — reiner Text-Ersetzer auf BEREITS KLASSIFIZIERTEN Modul-Objekten,
   kein `fs`, kein Pfad. `dateiname` ist nur die Bezeichnung in einer Fehlermeldung (s.
   `_regionSpanne`), kein Lesevorgang. */
// In welchen Dateien eine Region steht (Lese-App je Rezept, 04.12.2026): ohne Angabe nur im Kern.
function _regionDateien(region) { return region.dateien || ['vivodepot.html']; }

/* Notfallkarte und Zuschnitt: Erwartung statt Selbstauskunft. Welche Module gelten, gibt der Aufrufer dieser Datei einmal vor (hier aus den
   festen Pfaden in tools/lib/notfall-karte-module.js, im Gateway aus derselben Quelle), nie das Rezept. Das Rezept sagt nur, ob das
   Produkt sie trägt: nennt es keines, bleibt die Region leer und das Produkt zeigt die Notkarte; nennt es einen Teil, ein abweichendes oder
   eines doppelt, wird nicht gebaut. */
let _notfallKarteErwartung = null;
function notfallKarteErwartungSetzen(lesen) { _notfallKarteErwartung = lesen; }
function _notfallKartePruefen(treffer, datei) {
  const soll = typeof _notfallKarteErwartung === 'function' ? _notfallKarteErwartung() : null;
  if (!Array.isArray(soll) || !soll.length) throw new Error(datei + ': keine Vorgabe für die Module der Notfallkarte, nicht gebaut.');
  const leer = soll.filter((m) => !m || !m.eintraege || !Object.keys(m.eintraege).length).map((m) => m && m.inhalt);
  if (leer.length) throw new Error(datei + ': Modul der Notfallkarte ohne Einträge, nicht gebaut: ' + leer.join(', '));
  for (const m of soll) {
    const ist = treffer.filter((t) => t.roh.inhalt === m.inhalt);
    if (ist.length !== 1) throw new Error(datei + ': Modul der Notfallkarte ' + (ist.length ? 'mehrfach' : 'fehlt') + ', nicht gebaut: ' + m.inhalt);
    if (JSON.stringify(ist[0].roh) !== JSON.stringify(m)) throw new Error(datei + ': Modul der Notfallkarte weicht von der Vorgabe ab, nicht gebaut: ' + m.inhalt + ' (' + ist[0].basisname + ')');
  }
  const fremd = treffer.filter((t) => !soll.some((m) => m.inhalt === t.roh.inhalt)).map((t) => t.roh.inhalt);
  if (fremd.length) throw new Error(datei + ': unbekanntes Modul der Notfallkarte, nicht gebaut: ' + fremd.join(', '));
}
function _abWerkModuleAufText(quelle, klassifiziert, dateiname) {
  const ergebnis = { module: [] };
  // Zieldatei nach dem Dateinamen am Ende des Pfads: nur die Lese-App ist eine eigene Zieldatei, jede andere Bezeichnung
  // (ein voller Pfad, ein Produktname) meint den Kern.
  const datei = String(dateiname || '').split(/[\\/]/).pop() === 'vivodepot-lesen.html' ? 'vivodepot-lesen.html' : 'vivodepot.html';
  for (const region of AB_WERK_REGIONEN) {
    if (!_regionDateien(region).includes(datei)) continue;
    const treffer = klassifiziert.filter((m) => m.region === region);
    if (!treffer.length) continue;
    if (region.altKernOhnePlatz && quelle.indexOf(region.begin) < 0 && quelle.indexOf(region.ende) < 0) continue;
    // textsatz/bereichsErsatz sind Aktiv-Konzepte (genau eine Sprache bzw. genau ein Bündel-
    // Ersatz) — Bereich/Logikmodul/Vorlage sind flache Listen, mehrere Quellen dürfen
    // nebeneinander bestehen (s. AB_WERK_RANGFOLGE_TABELLE).
    const istListenTyp = region.modulTyp === 'logikModul' || region.modulTyp === 'bereich' || region.modulTyp === 'vorlage'
      || region.modulTyp === 'situation' || region.modulTyp === 'wizard'
      || region.modulTyp === 'dokumentModul' || region.modulTyp === 'dokumente' || region.modulTyp === 'standardVorlage'
      || region.modulTyp === 'angehoerigenVorlage' || region.modulTyp === 'rechtsraum' || region.modulTyp === 'sprachangebot' || region.modulTyp === 'rechtsraumTextsatz'
      || region.modulTyp === 'pruefmodul' || region.modulTyp === 'format' || region.modulTyp === 'feldUmzuege' || region.modulTyp === 'hilfeThemen'
      || region.modulTyp === 'formatEintrag' || region.modulTyp === 'formatZuordnung'
      || region.modulTyp === 'inhalt' || region.modulTyp === 'textsatz-lese-app' || region.modulTyp === 'inhaltNotfallKarte';
    if (Array.isArray(region.earlier) && !quelle.includes(region.begin)) {
      // One place today, several in the kernel that was delivered: each one gets the object it reads.
      for (const place of region.earlier) {
        const inhalt = place.of(treffer.map((m) => m.roh));
        if (inhalt === undefined) continue;
        const frueher = { ...region, kennung: place.kennung, begin: '/* ' + place.kennung + ':BEGIN */', ende: '/* ' + place.kennung + ':END */' };
        quelle = _regionNutzlastSetzen(quelle, frueher, inhalt, dateiname);
      }
      for (const m of treffer) ergebnis.module.push(m.basisname);
      continue;
    }
    if (region.modulTyp === 'inhaltNotfallKarte') _notfallKartePruefen(treffer, datei);
    const wert = istListenTyp ? treffer.map((m) => _asReadToday(m.roh)) : treffer[0].roh;
    if (!istListenTyp && treffer.length > 1) {
      throw new Error('Mehr als ein ' + region.modulTyp + '-Modul in unsignierteModulDateien — ' + region.kennung + ' trägt genau eines.');
    }
    quelle = _regionNutzlastSetzen(quelle, _regionAsNamedIn(quelle, region), wert, dateiname);
    for (const m of treffer) ergebnis.module.push(m.basisname);
  }
  return { quelle, ergebnis };
}

const VOR_DEPOT_MARKER_BEGIN = '<!-- AB_WERK_VOR_DEPOT_KONFIGURATION:BEGIN -->';
const VOR_DEPOT_MARKER_ENDE = '<!-- AB_WERK_VOR_DEPOT_KONFIGURATION:END -->';

function _vorDepotKonfigurationSpanne(quelle, datei) {
  const a = quelle.indexOf(VOR_DEPOT_MARKER_BEGIN);
  const b = quelle.indexOf(VOR_DEPOT_MARKER_ENDE);
  if (a < 0 || b < 0 || b < a) {
    throw new Error('Ab-Werk-Region AB_WERK_VOR_DEPOT_KONFIGURATION fehlt/beschädigt in ' + datei + ' — Kern-Marker verschoben? Nicht raten, nachsehen.');
  }
  return { innenStart: a + VOR_DEPOT_MARKER_BEGIN.length, innenEnde: b, aussenEnde: b + VOR_DEPOT_MARKER_ENDE.length };
}

// Reiner Text-Ersetzer, kein `fs` — der Backschritt für die Vor-Depot-Konfiguration selbst.
// `vorDepotKonfigurationInhaltFn` liefert `'window.__vorDepotKonfiguration = […];\n'` — im Kern-
// Repositorium dieselbe Funktion wie `vorDepotKonfigurationDateiInhalt` in vivodepot-vc-
// issuer.html (reine Serialisierung, kein Funktionsaufruf, kein dynamischer Code — Sicherheits-
// bedingung von U2-ADR-182 dort).
function _vorDepotKonfigurationAufText(quelle, modulauswahl, vorDepotKonfigurationInhaltFn, datei) {
  const { innenStart, innenEnde } = _vorDepotKonfigurationSpanne(quelle, datei);
  const zuweisung = vorDepotKonfigurationInhaltFn(modulauswahl).trim();   // 'window.__vorDepotKonfiguration = […];'
  const neuerInnenText = '\n<script id="vor-depot-konfiguration">' + zuweisung + '</script>\n';
  return quelle.slice(0, innenStart) + neuerInnenText + quelle.slice(innenEnde);
}

/* Auftrag (12.09.2026) — Korrektur eines echten 404: `serviceWorkerRegistrieren()` im
   Kern versucht `sw.js` unbedingt zu registrieren, sobald nicht `file://` — unabhängig davon, ob
   DIESER Dateisatz überhaupt ein `sw.js` mitbringt. Seit „Produkt ist eine Datei" (10.09.2026,
   PRODUKT_DATEISATZ = ['vivodepot.html']) trifft das auf JEDES konfektionierte Produkt zu: eine
   Prüferin, die die Datei über HTTP(S) statt `file://` öffnet, sieht einen Konsolen-404, den kein
   Fehlerpfad braucht (empirisch gemessen, nicht nur gelesen — Befund vom 12.09.2026).

   DIESELBE FAMILIE WIE AB_WERK_VOR_DEPOT_KONFIGURATION, nicht die generische AB_WERK_REGIONEN-
   Liste (die bildet Modul-DATEIEN auf Regionen ab, hier gibt es keine Modul-Datei, nur ein
   true/false/null-Tatbestand). Nativer Wert im ungebackenen Kern: `null` — „unbekannt, alter Weg
   gilt" (Bestandsschutz für JEDEN Dateisatz, der diese Region nie gebacken hat, allen voran die
   GEHOSTETE Fassung über `tools/modul-app-packen.js`/`dateisatzUndIndexAblegen`, die weiterhin
   ein echtes `sw.js` mitliefert und die Registrierung braucht). NUR wer explizit weiß, dass sein
   Dateisatz KEIN `sw.js` trägt, backt `false` — das ist der einzige Fall, den dieser Bau ändert. */
const SERVICE_WORKER_MARKER_BEGIN = '<!-- AB_WERK_SERVICE_WORKER_VORHANDEN:BEGIN -->';
const SERVICE_WORKER_MARKER_ENDE = '<!-- AB_WERK_SERVICE_WORKER_VORHANDEN:END -->';

function _serviceWorkerVorhandenSpanne(quelle, datei) {
  const a = quelle.indexOf(SERVICE_WORKER_MARKER_BEGIN);
  const b = quelle.indexOf(SERVICE_WORKER_MARKER_ENDE);
  if (a < 0 || b < 0 || b < a) {
    throw new Error('Ab-Werk-Region AB_WERK_SERVICE_WORKER_VORHANDEN fehlt/beschädigt in ' + datei + ' — Kern-Marker verschoben? Nicht raten, nachsehen.');
  }
  return { innenStart: a + SERVICE_WORKER_MARKER_BEGIN.length, innenEnde: b, aussenEnde: b + SERVICE_WORKER_MARKER_ENDE.length };
}

// Reiner Text-Ersetzer, kein `fs` — `vorhanden` ist ausdrücklich true/false, NIE aus dem Kern
// selbst ableitbar (der kennt seine eigenen Nachbardateien nicht). Der Aufrufer (Konfektionierer,
// Worker) kennt seinen eigenen Dateisatz — nur er darf das behaupten.
function _serviceWorkerVorhandenAufText(quelle, vorhanden, datei) {
  const { innenStart, innenEnde } = _serviceWorkerVorhandenSpanne(quelle, datei);
  const neuerInnenText = '\n<script id="ab-werk-service-worker-vorhanden">window.__abWerkServiceWorkerVorhanden = '
    + JSON.stringify(!!vorhanden) + ';</script>\n';
  return quelle.slice(0, innenStart) + neuerInnenText + quelle.slice(innenEnde);
}

/* Spezifikation 34.7 (md5 aa468bfa): die Angaben der Urheberin am Herkunftsort, BEIM ERZEUGEN geprüft. SELBSTENTHALTEN — kein require, kein fs: dieser Abschnitt wird byte-für-byte
   in den Worker kopiert und läuft dort ohne eine zweite Datei. Der Block HERKUNFTSORT_ANGABEN steht im Kern-Text, wie er hier ankommt (eingesetzt aus tools/herkunftsort-angaben.json
   durch tools/lib/bibliotheken-einsetzen.js); der Konfektionierer, die Prüfung (tools/herkunftsort-pruefen.js) und der Kern lesen dieselbe Stelle. tools/lib/herkunftsort-angaben.js führt diese Funktionen
   unter ihren alten Namen weiter (Erzeuger und Tests), eine Umsetzung, nicht zwei. */
const HERKUNFTSORT_BLOCK_ANFANG = '/* HERKUNFTSORT-ANGABEN:BEGIN — DAUERHAFT';
const HERKUNFTSORT_BLOCK_ENDE = '/* HERKUNFTSORT-ANGABEN:END */';
// Der Block im Text, samt Grenzen; null, wenn er fehlt.
function herkunftsortBlockFinden(text) {
  const a = text.indexOf(HERKUNFTSORT_BLOCK_ANFANG);
  if (a < 0) return null;
  const e = text.indexOf(HERKUNFTSORT_BLOCK_ENDE, a);
  if (e < 0) return null;
  return { start: a, ende: e + HERKUNFTSORT_BLOCK_ENDE.length, text: text.slice(a, e + HERKUNFTSORT_BLOCK_ENDE.length) };
}
// Die Konstante aus dem Block-Text lesen (der Block ist erzeugt: `Object.freeze` und Zeichenketten-Literale in fester Form, keine Ausführung).
function herkunftsortAngabenLesen(text) {
  const b = herkunftsortBlockFinden(text);
  if (!b) return null;
  const marke = /marke: '([^']+)'/.exec(b.text);
  const name = /name: '([^']+)'/.exec(b.text);
  const lizenz = /lizenz: '([^']+)'/.exec(b.text);
  const kopf = /schluessel: Object\.freeze\(\{(.*)\}\) \}\);/.exec(b.text);
  if (!marke || !name || !lizenz || !kopf) return null;
  const schluessel = {};
  for (const m of kopf[1].matchAll(/([A-Za-z0-9_]+): Object\.freeze\(\[([^\]]*)\]\)/g)) schluessel[m[1]] = [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  return { urheberin: { name: name[1], marke: marke[1] }, lizenz: lizenz[1], schluessel };
}
/* Ein Sprachmodul, das einen Herkunftsort-Schlüssel setzt, MUSS die Platzhalter tragen und DARF `{marke}`/`{marke_domain}` dort nicht führen. Liefert die Verstöße als Zeilen; leer = in
   Ordnung. Ein Modul, das den Schlüssel nicht setzt, ist hier kein Verstoß (das nackte Gerüst trägt keine Sprache, 36.4) — die Anzeige ergänzt dann die Angabe. Ohne Sprachmodul im
   Rezept gibt es nichts zu prüfen; MIT Sprachmodul und ohne Block im Kern-Text ist es NICHT prüfbar — das ist ein Fehler, kein Grün. */
function herkunftsortRezeptPruefen(kernText, module) {
  if (!(module || []).some((m) => m && m.modulTyp === 'textsatz' && m.texte)) return [];
  const angaben = herkunftsortAngabenLesen(kernText);
  if (!angaben) return ['der Kern trägt keinen Block HERKUNFTSORT_ANGABEN — die Angaben des Herkunftsorts sind nicht prüfbar'];
  const fehler = [];
  for (const m of module || []) {
    if (!m || m.modulTyp !== 'textsatz' || !m.texte) continue;
    for (const [k, platzhalter] of Object.entries(angaben.schluessel)) {
      const wert = m.texte['strings:' + k + '.text'];
      if (typeof wert !== 'string') continue;
      const wo = 'Sprachmodul ' + (m.kennung || m.sprache || '?') + ', ' + k;
      for (const p of platzhalter) if (!wert.includes(p)) fehler.push(wo + ': der Text trägt den Platzhalter ' + p + ' nicht — die Angabe der Urheberin darf nicht ersetzt werden (34.7)');
      if (/\{marke(_domain)?\}/.test(wert)) fehler.push(wo + ': {marke} ist am Herkunftsort nicht zulässig — er löst aus dem Branding auf, nicht aus der Urheberin (34.7)');
    }
  }
  return fehler;
}

/* DIE FUNKTION OHNE DATEISYSTEM — Voraussetzung für einen Worker (Cloudflare o. ä.), der beim
   Kauf konfektioniert statt vorab auf Platte — dort gibt es kein `node:fs`. Nimmt den Kern-TEXT
   (nicht einen Pfad) und bereits GEPARSTE Modul-Objekte (nicht Datei-Pfade), gibt den fertigen
   Produkt-TEXT zurück (schreibt ihn nicht).

   WAS DIESE FUNKTION NICHT KANN, WEIL SIE KEINE PFADE KENNT: sie lädt keine Modulquellen nach.
   `unsignierteModule` MUSS bereits die geparsten Modul-Objekte tragen ({modulTyp, roh,
   basisname} je Eintrag — `basisname` ist nur eine Bezeichnung für die Rückgabe/
   Fehlermeldungen, kein Lesevorgang). Wer sie im Worker aufruft, muss diese Objekte selbst
   beschaffen (WebDAV, KV, R2 — was auch immer dort „Datei" ersetzt). `modulauswahl` (der
   signierte Vor-Depot-Weg) war ohnehin nie an einen Pfad gebunden.

   `serviceWorkerVorhanden` (Default `false`, Auftrag 12.09.2026): JEDER heutige Aufrufer
   dieser Funktion baut ein Einzeldatei-Produkt ohne `sw.js` — `false` ist darum der ehrliche
   Default hier, nicht `null` (das wäre die alte, 404-erzeugende Zusage, für die es unter dieser
   Funktion heute keinen einzigen echten Fall gibt). Ein künftiger Aufrufer mit echtem `sw.js`
   im Dateisatz übergibt `true` ausdrücklich. */
const ENTWICKLERLEISTE_MARKEN = Object.freeze([
  ['/* ENTWICKLERLEISTE:BEGIN */', '/* ENTWICKLERLEISTE:END */'],
  ['<!-- ENTWICKLERLEISTE:BEGIN -->', '<!-- ENTWICKLERLEISTE:END -->'],
]);
function _entwicklerleisteSchneiden(text, datei) {
  let out = text;
  for (const [anfang, ende] of ENTWICKLERLEISTE_MARKEN) {
    for (let i = out.indexOf(anfang); i >= 0; i = out.indexOf(anfang)) {
      const j = out.indexOf(ende, i);
      if (j < 0) throw new Error('ENTWICKLERLEISTE-Marker ohne Ende in ' + datei);
      out = out.slice(0, i) + out.slice(j + ende.length);
    }
  }
  if (out.indexOf('ENTWICKLERLEISTE:') >= 0) throw new Error('ENTWICKLERLEISTE-Marker ohne Anfang in ' + datei);
  return out;
}
/* Eine Region zwischen zwei Marken, die je auf einer eigenen Zeile stehen, ganz herausschneiden (U2-ADR-494, 09.10.2026).
   Genau EINE Region: fehlt EINE der Marken, steht sie verkehrt oder doppelt, wird nicht gebacken (fail-closed, nicht raten). Ein Kern
   OHNE BEIDE Marken ist ein Kern vor U2-ADR-494 und baut wie bisher — dieselbe Rückwärtsregel wie beim Erscheinungsbild (Kern ohne
   Region). Dass der heutige Kern beide Marken trägt, hält die Probe der Kern-Testfläche am Kern fest. */
function _eineRegionSchneiden(text, [anfang, ende], name, datei) {
  const i = text.indexOf(anfang);
  const j = text.indexOf(ende);
  if (i < 0 && j < 0) return text;
  if (i < 0 || j < 0 || j < i) throw new Error(name + '-Marken fehlen oder stehen verkehrt in ' + datei + ' — nicht raten, nachsehen.');
  if (text.indexOf(anfang, i + 1) >= 0 || text.indexOf(ende, j + 1) >= 0) throw new Error(name + '-Marken stehen mehrfach in ' + datei + ' — genau eine Region.');
  let k = j + ende.length;
  if (text[k] === '\n') k += 1;
  return text.slice(0, i) + text.slice(k);
}
/* Kern-Testfläche: `window.__vdOeffentlich` ist eine Fläche für Proben und Werkzeuge, nicht für das Produkt. Sie fällt aus jedem
   Erzeugnis, außer bei der benannten Test-Option mitTestflaeche:true. Weg B ruft dieselbe Funktion. */
const KERN_TESTFLAECHE_MARKEN = Object.freeze(['/* KERN_TESTFLAECHE:BEGIN */', '/* KERN_TESTFLAECHE:END */']);
function _kernTestflaecheSchneiden(text, datei) { return _eineRegionSchneiden(text, KERN_TESTFLAECHE_MARKEN, 'KERN_TESTFLAECHE', datei); }
/* Nachlade-Zweig der Vor-Depot-Konfiguration: ein Produkt aus diesem Backschritt trägt die Konfiguration IMMER eingebacken, als
   Array-Zuweisung. Fehlt sie, ist das ein Baufehler; trägt sie sie, braucht das Produkt den Zweig nicht, der die Begleitdatei
   nachlädt. Nur Weg B (gehostete Modul-Apps, U2-ADR-182) lädt nach und schneidet ihn darum nicht. */
const VOR_DEPOT_NACHLADEN_MARKEN = Object.freeze(['/* VOR_DEPOT_NACHLADEN:BEGIN */', '/* VOR_DEPOT_NACHLADEN:END */']);
const VOR_DEPOT_EINGEBACKEN = '<script id="vor-depot-konfiguration">window.__vorDepotKonfiguration = [';
function _vorDepotNachladenSchneiden(text, datei) {
  // Leerraum um das Gleichheitszeichen ist frei (die Serialisierung gehört dem Bauweg); verlangt ist die Array-Zuweisung.
  if (!/<script id="vor-depot-konfiguration">window\.__vorDepotKonfiguration\s*=\s*\[/.test(text)) throw new Error('Die Vor-Depot-Konfiguration ist in ' + datei + ' nicht als Array eingebacken — ein Produkt lädt sie nicht nach (U2-ADR-494).');
  return _eineRegionSchneiden(text, VOR_DEPOT_NACHLADEN_MARKEN, 'VOR_DEPOT_NACHLADEN', datei);
}
const SPRACHKENNUNG_MUSTER = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/;
function _htmlLangAufText(text, module, datei) {
  const kennungen = [...new Set((module || [])
    .filter((m) => m && m.modulTyp === 'textsatz')
    .map((m) => (m.regeln && m.regeln.sprachkennung) || m.sprache))];
  if (kennungen.length === 0) return text;
  if (kennungen.length > 1) throw new Error('Mehr als eine Sprachkennung für ' + datei + ': ' + kennungen.join(', '));
  const kennung = kennungen[0];
  if (typeof kennung !== 'string' || !SPRACHKENNUNG_MUSTER.test(kennung)) throw new Error('Sprachkennung ist kein Sprach-Tag: ' + JSON.stringify(kennung));
  const m = /<html\b([^>]*)\blang="[^"]*"/.exec(text);
  if (m) return text.slice(0, m.index) + '<html' + m[1] + 'lang="' + kennung + '"' + text.slice(m.index + m[0].length);
  const ohne = /<html\b/.exec(text);
  if (!ohne) return text;
  return text.slice(0, ohne.index) + '<html lang="' + kennung + '"' + text.slice(ohne.index + ohne[0].length);
}
/* Seitenbeschreibung (14.12.2026, Lighthouse „meta-description“): das Produkt trägt `<meta name="description">` mit dem Leitsatz
   seines Sprachmoduls (`strings:appTagline.text`, derselbe Satz wie auf der Startseite). Der Kern trägt nur die Stelle, ohne Text:
   `<meta name="description" content="">`. Gefüllt wird allein diese Stelle; ein Kern ohne sie (jede Fassung bis v1.0.1086)
   bleibt Byte für Byte unverändert, damit der Shop ausgelieferte Fassungen gleich nachbaut (tools/altkern-nachbau-pruefen.js).
   Ein Rezept ohne Sprachmodul, ohne Leitsatz oder mit einem Platzhalter darin (der erst zur Laufzeit aufgelöst wird) lässt die
   Stelle leer. Gebacken wie `lang`, im Vergleich ab Werk auf die leere Stelle neutralisiert. */
const META_BESCHREIBUNG_KENNUNG = 'strings:appTagline.text';
const META_BESCHREIBUNG_MUSTER = /<meta name="description" content="[^"]*">/;
function _attributText(s) { return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function _metaBeschreibungAufText(text, module, datei) {
  if (!META_BESCHREIBUNG_MUSTER.test(text)) return text;
  const saetze = [...new Set((module || [])
    .filter((m) => m && m.modulTyp === 'textsatz' && m.texte && typeof m.texte[META_BESCHREIBUNG_KENNUNG] === 'string')
    .map((m) => m.texte[META_BESCHREIBUNG_KENNUNG].trim())
    .filter((satz) => satz && !/\{[^}]+\}/.test(satz)))];
  if (saetze.length === 0) return text;
  if (saetze.length > 1) throw new Error('Mehr als ein Leitsatz für die Seitenbeschreibung von ' + datei + ' — genau ein Sprachmodul trägt ihn.');
  return text.replace(/<meta name="description" content="[^"]*">/, () => '<meta name="description" content="' + _attributText(saetze[0]) + '">');
}
/* ── App-Angaben (22.12.2026): Name, Farben, Icons und Web-Manifest der installierten Anwendung ──────────────────────
   Der Kern und die Lese-App tragen im Kopf nur leere Plätze: die drei Angaben apple-mobile-web-app-title, application-name und
   theme-color ohne Inhalt, das Web-Manifest als Gerüst mit leeren Feldern und einen leeren Bereich NAVICON. Gefüllt werden sie aus
   den Modulen modulTyp 'appAngaben' des Rezepts, je Feld aus genau einem Modul (die Marke bringt Name, Farben und Bilder, die Sprache
   Beschreibung, Sprachkennung und Schreibrichtung). Ein leerer Platz ohne Angaben oder mit unvollständigen Angaben bricht den Bau ab:
   eine App ohne Namen und Icon geht nicht hinaus. Eine Datei ohne leeren Platz (jede Fassung davor) bleibt Byte für Byte gleich. */
const APP_ANGABEN_TYP = 'appAngaben';
const APP_ANGABEN_KOPF = Object.freeze(['modulTyp', 'moduleVersion', 'id', 'herkunft', '_dok']);
const APP_ANGABEN_BILDER = Object.freeze(['64', '180', '192', '512']);
const APP_ANGABEN_META = Object.freeze([['apple-mobile-web-app-title', 'name'], ['application-name', 'name'], ['theme-color', 'themenfarbe']]);
/* Impressum und Datenschutzerklärung der Urheberin am Herkunftsort (23.12.2026): eine leere Region im Skript von Kern und Lese-App. Auch unter
   fremder Marke unersetzbar (U2-ADR-400), darum nur aus einem Modul der Urheberin (herkunft vivodepot). Ohne Angabe bleibt die Region leer
   und die App zeigt keinen Link; eine halbe oder ungültige Angabe bricht den Bau ab. */
const HERKUNFTSORT_ADRESSEN_LEER = /(\/\* HERKUNFTSORT-ADRESSEN:BEGIN\b[^\n]*\*\/\nconst HERKUNFTSORT_ADRESSEN = )null(;\n\/\* HERKUNFTSORT-ADRESSEN:END \*\/)/;
/* Die Wortmarke (23.12.2026): ein oder zwei Stücke aus dem Markenteil (Feld wortmarke), an zwei Plätzen: im Markup der Kopfzeile und als Region
   WORTMARKE im Skript. Trägt eine Datei einen der Plätze, ist die Angabe Pflicht. */
const WORTMARKE_LEER = /(\/\* WORTMARKE:BEGIN\b[^\n]*\*\/\nconst WORTMARKE = )null(;\n\/\* WORTMARKE:END \*\/)/;
const WORTMARKE_MARKUP_LEER = /(<span class="logo-wort" data-ab-werk-wortmarke>)(<\/span>)/;
const WORTMARKE_STUECK = /^[\p{L}\p{N}](?:[\p{L}\p{N}\p{M} .&'-]{0,39})$/u;
const HERKUNFTSORT_ADRESSE = /^https:\/\/[a-z0-9.-]+\/[A-Za-z0-9._~\/?=&-]*$/;
const NAVICON_BEREICH = /(<!-- NAVICON:BEGIN\b[^\n]*-->\n)(<!-- NAVICON:END -->)/;
const APP_MANIFEST_LINK = /<link rel="manifest" href="data:application\/manifest\+json;base64,([A-Za-z0-9+\/=]+)">/;
const HERKUNFTSORT_FELDER = Object.freeze(['impressum', 'datenschutz', 'sourceCode', 'namespace']);
function appAngabenLesen(module) {
  const teile = (module || []).filter((m) => m && m.modulTyp === APP_ANGABEN_TYP);
  if (!teile.length) return null;
  const a = {};
  for (const teil of teile) {
    for (const feld of Object.keys(teil)) {
      if (APP_ANGABEN_KOPF.includes(feld)) continue;
      if (Object.prototype.hasOwnProperty.call(a, feld)) throw new Error('App-Angaben: „' + feld + '" steht in mehr als einem Modul (' + (teil.id || '?') + ') — zwei Quellen.');
      if (HERKUNFTSORT_FELDER.includes(feld) && teil.herkunft !== 'vivodepot') throw new Error('App-Angaben: „' + feld + '" steht am Herkunftsort und kommt nur aus dem Modul der Urheberin (' + (teil.id || '?') + ').');
      a[feld] = teil[feld];
    }
  }
  const fehler = [];
  for (const feld of ['name', 'kurzname', 'beschreibung']) if (typeof a[feld] !== 'string' || !a[feld].trim()) fehler.push(feld);
  for (const feld of ['themenfarbe', 'hintergrundfarbe']) if (typeof a[feld] !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(a[feld])) fehler.push(feld);
  if (typeof a.sprache !== 'string' || !SPRACHKENNUNG_MUSTER.test(a.sprache)) fehler.push('sprache');
  if (!['ltr', 'rtl', 'auto'].includes(a.richtung)) fehler.push('richtung');
  // Nur PNG als Base64: der Anfang ist die PNG-Kennung, die übrigen Zeichen können kein Attribut verlassen.
  for (const g of APP_ANGABEN_BILDER) if (!a.bilder || typeof a.bilder[g] !== 'string' || !/^iVBORw0KGgo[A-Za-z0-9+\/]+={0,2}$/.test(a.bilder[g])) fehler.push('bilder.' + g);
  if (HERKUNFTSORT_FELDER.some((feld) => a[feld] !== undefined)) {
    const adresse = (s) => typeof s === 'string' && HERKUNFTSORT_ADRESSE.test(s);
    if (!adresse(a.impressum)) fehler.push('impressum');
    if (!a.datenschutz || !adresse(a.datenschutz.de) || !adresse(a.datenschutz.en)) fehler.push('datenschutz');
    if (a.sourceCode !== undefined && !adresse(a.sourceCode)) fehler.push('sourceCode');
    if (a.namespace !== undefined && !/^urn:[a-z0-9][a-z0-9-]{0,31}:$/.test(a.namespace)) fehler.push('namespace');
  }
  if (fehler.length) throw new Error('App-Angaben unvollständig oder ungültig: ' + fehler.join(', ') + ' — nicht gebaut.');
  return a;
}
function naviconLinksAusAngaben(a) {
  return '<link rel="apple-touch-icon" href="data:image/png;base64,' + a.bilder['180'] + '">\n'
    + '<link rel="icon" type="image/png" href="data:image/png;base64,' + a.bilder['64'] + '">';
}
function webManifestLeer(o) { return !!o && typeof o === 'object' && o.name === '' && Array.isArray(o.icons) && o.icons.length === 0; }
// Füllt das Gerüst; Reihenfolge und alle übrigen Felder (Start, Geltungsbereich, Dateiarten) bleiben die der Datei.
function webManifestFuellen(o, a) {
  const werte = { name: a.name, short_name: a.kurzname, description: a.beschreibung, lang: a.sprache, dir: a.richtung,
    theme_color: a.themenfarbe, background_color: a.hintergrundfarbe,
    icons: ['192', '512'].map((g) => ({ src: 'data:image/png;base64,' + a.bilder[g], sizes: g + 'x' + g, type: 'image/png', purpose: 'any' })) };
  const fehlt = Object.keys(werte).filter((k) => !Object.prototype.hasOwnProperty.call(o, k));
  if (fehlt.length) throw new Error('Web-Manifest: im Gerüst fehlt der Platz ' + fehlt.join(', ') + '.');
  return Object.assign({}, o, werte);
}
function _base64Lesen(s) { return new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))); }
function _base64Schreiben(text) {
  let roh = '';
  for (const b of new TextEncoder().encode(text)) roh += String.fromCharCode(b);
  return btoa(roh);
}
const _metaPlatz = (name, wert) => '<meta name="' + name + '" content="' + _attributText(wert) + '">';
function appAngabenPlaetze(text) {
  const m = APP_MANIFEST_LINK.exec(text);
  return { meta: APP_ANGABEN_META.filter(([name]) => text.includes(_metaPlatz(name, ''))).map(([name]) => name),
    manifest: !!m && webManifestLeer(JSON.parse(_base64Lesen(m[1]))), navicon: NAVICON_BEREICH.test(text),
    adressen: HERKUNFTSORT_ADRESSEN_LEER.test(text), wortmarke: WORTMARKE_LEER.test(text) || WORTMARKE_MARKUP_LEER.test(text) };
}
function _appAngabenAufText(text, module, datei) {
  const offen = appAngabenPlaetze(text);
  if (!offen.meta.length && !offen.manifest && !offen.navicon && !offen.adressen && !offen.wortmarke) return text;
  const a = appAngabenLesen(module);
  if (!a) throw new Error('Kein Modul „' + APP_ANGABEN_TYP + '" im Rezept — ' + datei + ' ginge ohne Namen, Farben und Icons hinaus, nicht gebaut.');
  for (const [name, feld] of APP_ANGABEN_META) if (offen.meta.includes(name)) text = text.replace(_metaPlatz(name, ''), () => _metaPlatz(name, a[feld]));
  if (offen.manifest) text = text.replace(APP_MANIFEST_LINK, (_, b64) => '<link rel="manifest" href="data:application/manifest+json;base64,'
    + _base64Schreiben(JSON.stringify(webManifestFuellen(JSON.parse(_base64Lesen(b64)), a))) + '">');
  if (offen.navicon) text = text.replace(NAVICON_BEREICH, (_, anfang, ende) => anfang + naviconLinksAusAngaben(a) + '\n' + ende);
  if (offen.adressen && a.impressum) {
    const wert = JSON.stringify({ impressum: a.impressum, datenschutz: { de: a.datenschutz.de, en: a.datenschutz.en }, sourceCode: a.sourceCode, namespace: a.namespace });
    text = text.replace(HERKUNFTSORT_ADRESSEN_LEER, (_, anfang, ende) => anfang + wert + ende);
  }
  if (offen.wortmarke) {
    const stuecke = a.wortmarke;
    if (!Array.isArray(stuecke) || !stuecke.length || stuecke.length > 2 || !stuecke.every((s) => typeof s === 'string' && WORTMARKE_STUECK.test(s))) {
      throw new Error('App-Angaben unvollständig oder ungültig: wortmarke — ' + datei + ' nicht gebaut.');
    }
    const markup = stuecke.map((s, i) => '<span class="' + (i ? 'lw-depot' : 'lw-vivo') + '">' + _attributText(s) + '</span>').join('');
    text = text.replace(WORTMARKE_LEER, (_, anfang, ende) => anfang + JSON.stringify(stuecke) + ende)
      .replace(WORTMARKE_MARKUP_LEER, (_, anfang, ende) => anfang + markup + ende);
  }
  return text;
}
/* ── Texte vor dem Start (22.12.2026) ──────────────────────────────────────────────────────────────────────────────────
   Was im statischen Markup steht, bevor (oder ohne daß) ein Skript läuft: Seitentitel, Hinweis ohne JavaScript, Hinweis am Eingang,
   Hinweis der gesicherten Kopie und die ersten Beschriftungen der Kopfzeile. Der Kern trägt dort nur Plätze:
     data-ab-werk-text="<Schlüssel>"    → Text des leeren Elements
     data-ab-werk-label="<Schlüssel>"   → aria-label
     data-ab-werk-sprache="<Schlüssel>" → lang (der Text im Modul ist ein Sprach-Tag)
     data-ab-werk-absatz="<Reihe>"      → ein Absatz je Nummer, die das Sprachmodul führt: `<Reihe>Absatz1` mit `<Reihe>Sprache1`, `<Reihe>Absatz2` …
   Gefüllt aus dem Sprachmodul des Rezepts (`strings:<Schlüssel>.text`), `{marke}` aus dem Marken-Modul (der Kern trägt keine). Das Platz-Attribut bleibt stehen: daran setzt der Gerüst-Vergleich zurück (vorStartNeutral). Fehlt dem Sprachmodul ein Text, bricht der Bau ab. Ohne Sprachmodul (Testbauten)
   bleiben die Plätze stehen; ausgeliefert wird das nicht (vorStartPlaetzeVerweigern). Ein Kern ohne Plätze bleibt Byte für Byte gleich. */
const VOR_START_PLATZ = / data-ab-werk-(text|label|sprache)="([A-Za-z0-9]+)"/;
const VOR_START_LEER = / data-ab-werk-(?:text="([A-Za-z0-9]+)"[^<>]*><\/|label="([A-Za-z0-9]+)"(?! aria-label=)|sprache="([A-Za-z0-9]+)"(?! lang=)|absatz="([A-Za-z0-9]+)"(?! lang=))/g;
const VOR_START_REIHE = /<p data-ab-werk-absatz="([A-Za-z0-9]+)"><\/p>/g;
const vorStartLeerePlaetze = (text) => [...String(text).matchAll(VOR_START_LEER)].map((m) => m[1] || m[2] || m[3] || m[4]);
function vorStartNeutral(text) {
  return text.replace(/( data-ab-werk-text="[A-Za-z0-9]+"[^<>]*>)[^<]*(<\/)/g, '$1$2')
    .replace(/( data-ab-werk-(?:label|sprache)="[A-Za-z0-9]+") (?:aria-label|lang)="[^"]*"/g, '$1')
    .replace(/(<p data-ab-werk-absatz="([A-Za-z0-9]+)") lang="[^"]*">[^<]*<\/p>(?:<p data-ab-werk-absatz="\2" lang="[^"]*">[^<]*<\/p>)*/g, '$1></p>');
}
const VOR_START_ELEMENT = /<([a-z][a-z0-9]*)((?: [a-z][a-z-]*(?:="[^"<>]*")?)*? data-ab-werk-(?:text|label|sprache)="[A-Za-z0-9]+"(?: [a-z][a-z-]*(?:="[^"<>]*")?)*)>(<\/\1>)?/g;
function _vorStartTexteAufText(text, module, datei) {
  if (vorStartLeerePlaetze(text).length === 0) return text;
  const sprachmodule = (module || []).filter((m) => m && m.modulTyp === 'textsatz' && m.texte);
  if (sprachmodule.length === 0) return text;
  const marke = () => {
    const eigen = (module || []).find((m) => m && m.modulTyp === 'branding' && typeof m.name === 'string' && m.name.trim());
    if (!eigen) throw new Error('Texte vor dem Start: keine Marke für {marke} in ' + datei + ' — nicht gebaut.');
    return eigen.name.trim();
  };
  const fehlt = [];
  const lesen = (schluessel, nur) => {
    const kennung = 'strings:' + schluessel + '.text';
    const quelle = (nur ? [nur] : sprachmodule).find((m) => typeof m.texte[kennung] === 'string' && m.texte[kennung].trim());
    if (!quelle) { fehlt.push(kennung); return ''; }
    const satz = quelle.texte[kennung].replace(/\{marke\}/g, marke);
    if (/\{[A-Za-z]+\}/.test(satz)) throw new Error('Text vor dem Start mit offenem Platzhalter: ' + kennung + ' — nicht gebaut.');
    return satz;
  };
  const inhaltText = (satz) => satz.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const spracheGeprueft = (satz, schluessel) => {
    if (satz && !SPRACHKENNUNG_MUSTER.test(satz)) throw new Error('Text vor dem Start: „' + schluessel + '“ ist kein Sprach-Tag — nicht gebaut.');
    return satz;
  };
  // Alle Absätze einer Reihe aus einem Modul, in der Folge ihrer Nummern; fehlt eine Nummer oder ihre Sprache, fehlt der Text.
  const absaetze = (_, reihe) => {
    const nummern = (m) => Object.keys(m.texte).map((k) => new RegExp('^strings:' + reihe + '(?:Absatz|Sprache)([1-9][0-9]?)\\.text$').exec(k)).filter(Boolean).map((t) => Number(t[1]));
    const modul = sprachmodule.find((m) => nummern(m).length) || sprachmodule[0];
    return Array.from({ length: Math.max(1, ...nummern(modul)) }, (__, i) => '<p data-ab-werk-absatz="' + reihe + '" lang="'
      + spracheGeprueft(lesen(reihe + 'Sprache' + (i + 1), modul), reihe + 'Sprache' + (i + 1)) + '">' + inhaltText(lesen(reihe + 'Absatz' + (i + 1), modul)) + '</p>').join('');
  };
  const aus = text.replace(VOR_START_REIHE, absaetze).replace(VOR_START_ELEMENT, (ganz, name, attribute, ende) => {
    let inhalt = '';
    const neu = attribute.replace(new RegExp(VOR_START_PLATZ.source, 'g'), (platz, art, schluessel) => {
      const satz = lesen(schluessel);
      if (art === 'label') return platz + ' aria-label="' + _attributText(satz) + '"';
      if (art === 'sprache') return platz + ' lang="' + spracheGeprueft(satz, schluessel) + '"';
      if (!ende) throw new Error('Text vor dem Start: der Platz „' + schluessel + '“ in ' + datei + ' ist nicht leer — nicht gebaut.');
      inhalt = inhaltText(satz);
      return platz;
    });
    return '<' + name + neu + '>' + inhalt + (ende || '');
  });
  if (fehlt.length) throw new Error('Texte vor dem Start fehlen im Sprachmodul: ' + fehlt.join(', ') + ' — ' + datei + ' nicht gebaut.');
  return aus;
}
/* ── Erscheinungsbild: die Schutzregeln des Kerns, beim Bauen (U2-ADR-473 Nachtrag, v894, Auflagen B und D) ──────────
   Der Kern prüft ein Erscheinungsbild selbst, im <script id="erscheinungsbild"> (erscheinungsbildPruefen). Hier steht
   DIESELBE Prüfung ein zweites Mal, weil dieser Abschnitt auch im Download-Gateway läuft (Cloudflare Worker): dort gibt
   es weder `vm` noch `new Function`, Kern-Code läßt sich also nicht ausführen. Die REGELN sind trotzdem nur einmal da:
   sie stehen als JSON im Block ERSCHEINUNGSBILD_REGELN des Kerns und werden von hier gelesen, nicht kopiert. Dass beide
   Umsetzungen gleich urteilen, hält tests/erscheinungsbild-pruefung.test.js an einem gemeinsamen Satz von Fällen fest. */
const ERSCHEINUNGSBILD_REGELN_ANFANG = 'const ERSCHEINUNGSBILD_REGELN = Object.freeze(';
const ERSCHEINUNGSBILD_REGELN_ENDE = ');\n/* Ende ERSCHEINUNGSBILD_REGELN */';
const ERSCHEINUNGSBILD_REGION_BEGIN = '/* AB_WERK_ERSCHEINUNGSBILD_PRODUKT:BEGIN */';
function erscheinungsbildRegelnLesen(kernText) {
  const a = kernText.indexOf(ERSCHEINUNGSBILD_REGELN_ANFANG);
  if (a < 0) return null;
  const e = kernText.indexOf(ERSCHEINUNGSBILD_REGELN_ENDE, a);
  if (e < 0) return null;
  const regeln = JSON.parse(kernText.slice(a + ERSCHEINUNGSBILD_REGELN_ANFANG.length, e));
  return Object.keys(regeln).length ? regeln : null;   // die ungefüllte Quelldatei trägt keine
}
const _EB_WERT_ZEICHEN = /^[#a-zA-Z0-9 .,%()'"+\-*/]{1,300}$/;
const _EB_WERT_VERBOTEN = /url\(|expression\(|image-set\(|attr\(|\/\*|@|!|\\|[;{}<>]/i;
const _EB_VERWEIS = /var\(\s*(--[a-z0-9-]+)\s*(?:,([^()]*(?:\([^()]*\))?[^()]*))?\)/g;
function _ebAufloesen(wert, tokens, tiefe = 0) {
  if (tiefe > 12) return null;
  let offen = false;
  const aus = wert.replace(_EB_VERWEIS, (_, name, rueckfall) => {
    if (Object.prototype.hasOwnProperty.call(tokens, name)) return _ebAufloesen(tokens[name], tokens, tiefe + 1) || ((offen = true), '');
    if (rueckfall !== undefined) return _ebAufloesen(rueckfall.trim(), tokens, tiefe + 1) || ((offen = true), '');
    offen = true;
    return '';
  });
  return offen ? null : aus.trim();
}
function _ebHex(wert) {
  if (typeof wert !== 'string') return null;
  const w = wert.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(w)) return w.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(w)) return ('#' + w[1] + w[1] + w[2] + w[2] + w[3] + w[3]).toLowerCase();
  return null;
}
function _ebLeuchtdichte(hex) {
  const k = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2];
}
function _ebKontrast(a, b) {
  const x = _ebLeuchtdichte(a);
  const y = _ebLeuchtdichte(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function _ebPx(wert) {
  const m = /^(-?[0-9]+(?:\.[0-9]+)?)(px|rem)$/.exec(String(wert).trim());
  if (!m) return null;
  return m[2] === 'rem' ? parseFloat(m[1]) * 16 : parseFloat(m[1]);
}
/* Die Layout-Beschreibung (W3, U2-ADR-473): WÖRTLICH die Funktion _ebLayoutPruefen aus dem Kopf-Skript des Kerns
   (tests/erscheinungsbild-pruefung.test.js vergleicht die beiden Texte und urteilt mit beiden über denselben Satz von Fällen). */
function _ebLayoutPruefen(layout, R) {
  const L = R.layout, funde = [];
  const fund = function (schluessel, grund) { funde.push({ ebene: 'layout', schluessel: schluessel, grund: grund }); };
  const objekt = function (o) { return !!o && typeof o === 'object' && !Array.isArray(o); };
  const eigen = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  if (!objekt(layout)) { fund(null, 'layout-kein-objekt'); return funde; }
  if (!Object.keys(layout).length) return funde;
  for (const k of Object.keys(layout)) {
    if (k === 'faecher') continue;
    if (!eigen(L.parameter, k)) fund(k, 'layout-schluessel-unbekannt');
    else if (L.parameter[k].indexOf(layout[k]) < 0) fund(k, 'parameter-unbekannt');
  }
  if (!objekt(layout.faecher)) { fund('faecher', 'faecher-kein-objekt'); return funde; }
  const gezaehlt = {};
  for (const fach of Object.keys(layout.faecher)) {
    if (L.faecher.indexOf(fach) < 0) { fund(fach, 'fach-unbekannt'); continue; }
    const liste = layout.faecher[fach];
    if (!Array.isArray(liste)) { fund(fach, 'fach-keine-liste'); continue; }
    for (const e of liste) {
      if (!objekt(e) || typeof e.baustein !== 'string') { fund(fach, 'eintrag-kein-objekt'); continue; }
      if (Object.keys(e).some(function (k) { return k !== 'baustein' && k !== 'form'; })) fund(e.baustein, 'eintrag-schluessel-unbekannt');
      if (!eigen(L.bausteine, e.baustein)) { fund(e.baustein, 'baustein-unbekannt'); continue; }
      const def = L.bausteine[e.baustein];
      gezaehlt[e.baustein] = (gezaehlt[e.baustein] || 0) + 1;
      if (gezaehlt[e.baustein] === 2) fund(e.baustein, 'baustein-doppelt');
      if (!eigen(def, fach)) { fund(e.baustein, 'baustein-falsches-fach'); continue; }
      const formen = def[fach];
      if (formen.length ? formen.indexOf(e.form === undefined ? formen[0] : e.form) < 0 : e.form !== undefined) fund(e.baustein, 'form-unbekannt');
    }
  }
  for (const name of Object.keys(L.bausteine)) {
    if (gezaehlt[name] || L.optional.indexOf(name) >= 0) continue;
    fund(name, R.pflicht.indexOf(name) >= 0 ? 'pflicht-fehlt' : 'baustein-fehlt');
  }
  return funde;
}
/* Die Grammatik eines `stil`-Teils — dieselbe wie _ebStilPruefen im Kern (Lesart B, Auflagen der Gegenlesung 1–3). */
function _ebStilPruefen(teil, text, R) {
  const g = [];
  if (!/^[a-z][a-z0-9-]{0,40}$/.test(teil)) g.push('stil-teilname');
  if (typeof text !== 'string' || text.length > 600000) { g.push('stil-kein-text'); return g; }
  if (/<|\\|!important|expression\(|behavior\s*:|-moz-binding|javascript:|\/\*/i.test(text)) g.push('stil-verboten');
  const at = text.match(/@[a-zA-Z-]+/g) || [];
  if (!at.every((a) => R.stilAtRegeln.includes(a.slice(1).toLowerCase()))) g.push('stil-at-regel');
  const urls = text.match(/url\(\s*["']?[^"')\s]*/gi) || [];
  if (!urls.every((u) => { const ziel = u.replace(/^url\(\s*["']?/i, ''); return R.stilUrlErlaubt.some((p) => ziel.startsWith(p)); })) g.push('stil-url');
  const inhalte = text.match(/(^|[;{\s])content\s*:[^;}]*/g) || [];
  if (!inhalte.every((c) => {
    const w = c.replace(/^[;{\s]*content\s*:/, '').trim();
    if (/^(none|normal|counters?\([^)]*\))$/.test(w)) return true;
    const m = /^(["'])([^"']*)\1$/.exec(w);
    return !!m && Array.from(m[2]).every((z) => R.inhaltZeichen.includes(z));
  })) g.push('stil-content');
  let tiefe = 0;
  let start = 0;
  const muster = new RegExp(R.geschuetztMuster, 'i');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '{') {
      const sel = text.slice(start, i).trim();
      if (sel && sel[0] !== '@' && !/^(from|to|[0-9.]+%)(\s*,\s*(from|to|[0-9.]+%))*$/.test(sel)
        && sel.split(',').some((x) => muster.test(x.trim().replace(/\s+/g, ' '))) && !g.includes('stil-geschuetzt')) g.push('stil-geschuetzt');
      tiefe++;
      start = i + 1;
    } else if (c === '}') { tiefe--; start = i + 1; if (tiefe < 0) break; } else if (c === ';') start = i + 1;
  }
  if (tiefe !== 0) g.push('stil-klammern');
  return g;
}
/* Dasselbe Urteil wie erscheinungsbildPruefen im Kern — Form { gueltig, verworfene, verstoesse }. */
function _erscheinungsbildPruefen(modul, R) {
  const verworfene = [];
  const verstoesse = [];
  if (!modul || typeof modul !== 'object' || Array.isArray(modul)) return { gueltig: false, verworfene: [{ ebene: null, schluessel: null, grund: 'kein-objekt' }], verstoesse };
  for (const s of Object.keys(modul)) if (!R.schluessel.includes(s)) verworfene.push({ ebene: null, schluessel: s, grund: 'unbekannter-schluessel' });
  if (modul.modulTyp !== (R.modulTyp || 'erscheinungsbild')) verworfene.push({ ebene: null, schluessel: 'modulTyp', grund: 'falscher-modultyp' });
  // `layout` (W3, LAYOUT_PFLICHT): dieselbe Prüfung wie im Kern, an derselben Stelle.
  if (modul.layout !== undefined) for (const f of _ebLayoutPruefen(modul.layout, R)) verworfene.push(f);
  const bekannt = (n) => R.token.includes(n) || R.geschuetzt.includes(n);
  const ebenen = {};
  for (const ebene of Object.keys(R.ebenen)) {
    const roh = modul[ebene];
    ebenen[ebene] = {};
    if (roh === undefined && ebene !== 'basis') continue;
    if (!roh || typeof roh !== 'object' || Array.isArray(roh)) { verworfene.push({ ebene, schluessel: null, grund: 'ebene-kein-objekt' }); continue; }
    for (const [name, wert] of Object.entries(roh)) {
      if (R.geschuetzt.includes(name)) { verworfene.push({ ebene, schluessel: name, grund: 'geschuetzt' }); continue; }
      if (!R.token.includes(name)) { verworfene.push({ ebene, schluessel: name, grund: 'unbekannt' }); continue; }
      if (typeof wert !== 'string' || !_EB_WERT_ZEICHEN.test(wert) || _EB_WERT_VERBOTEN.test(wert)) { verworfene.push({ ebene, schluessel: name, grund: 'grammatik' }); continue; }
      const verweise = wert.match(/var\(\s*--[a-z0-9-]+/g) || [];
      if (!verweise.every((v) => bekannt(v.replace(/^var\(\s*/, '')))) { verworfene.push({ ebene, schluessel: name, grund: 'unbekannter-verweis' }); continue; }
      ebenen[ebene][name] = wert;
    }
  }
  if (!Object.keys(ebenen.basis).length) verworfene.push({ ebene: 'basis', schluessel: null, grund: 'basis-leer' });
  if (modul.stil !== undefined) {
    if (!modul.stil || typeof modul.stil !== 'object' || Array.isArray(modul.stil)) verworfene.push({ ebene: 'stil', schluessel: null, grund: 'stil-kein-objekt' });
    else for (const [teil, text] of Object.entries(modul.stil)) for (const grund of _ebStilPruefen(teil, text, R)) verworfene.push({ ebene: 'stil', schluessel: teil, grund });
  }
  for (const ebene of Object.keys(R.ebenen)) {
    const t = Object.assign({}, ebenen.basis, ebene === 'basis' ? {} : ebenen[ebene]);
    for (const [vorne, hinten] of R.kontrast) {
      const a = _ebHex(_ebAufloesen(t[vorne] || '', t));
      const b = _ebHex(_ebAufloesen(t[hinten] || '', t));
      if (!a || !b) { verstoesse.push({ regel: 'kontrast-unbestimmbar', ebene, schluessel: vorne + '/' + hinten }); continue; }
      const k = _ebKontrast(a, b);
      if (k < R.kontrastMindest) verstoesse.push({ regel: 'kontrast', ebene, schluessel: vorne + '/' + hinten, wert: Number(k.toFixed(2)) });
    }
    for (const name of Object.keys(t)) {
      const grenze = Object.prototype.hasOwnProperty.call(R.mindestPx, name) ? R.mindestPx[name] : (name.startsWith('--fs-') ? R.schriftMindestPx : null);
      if (grenze === null) continue;
      const aufgeloest = _ebAufloesen(t[name], t);
      if (aufgeloest === null) { verstoesse.push({ regel: 'groesse-unbestimmbar', ebene, schluessel: name }); continue; }
      const px = _ebPx(aufgeloest);
      if (px !== null && px < grenze) verstoesse.push({ regel: 'mindestgroesse', ebene, schluessel: name, wert: px });
    }
  }
  return { gueltig: !verworfene.length && !verstoesse.length, verworfene, verstoesse };
}
/* Die vier Fälle (mit dem Gateway-Eigentümer abgestimmt, 02.10.2026): Kern ohne Region und ohne Modul → wie bisher (Rückwärtsverträglichkeit
   gegen einen Kern vor v894); Kern ohne Region MIT Modul → Fehler (Rezept passt nicht zum Kern); Kern MIT Region ohne Modul
   → Fehler (sonst ein still nacktes Produkt); beide da → prüfen, bei Verstoß Fehler. */
function _erscheinungsbildVorBacken(kernText, klassifiziert, datei) {
  const module = klassifiziert.filter((m) => m.roh && m.roh.modulTyp === 'erscheinungsbild');
  const regionDa = kernText.includes(ERSCHEINUNGSBILD_REGION_BEGIN);
  if (!regionDa && !module.length) return;
  if (!regionDa) throw new Error('Erscheinungsbild-Modul ' + module[0].basisname + ', aber ' + datei + ' trägt keine Region AB_WERK_ERSCHEINUNGSBILD_PRODUKT — Rezept und Kern passen nicht zusammen.');
  if (!module.length) throw new Error(datei + ' trägt die Region AB_WERK_ERSCHEINUNGSBILD_PRODUKT, das Rezept kein Erscheinungsbild-Modul — das Produkt wäre nackt.');
  const R = erscheinungsbildRegelnLesen(kernText);
  if (!R) throw new Error(datei + ': Block ERSCHEINUNGSBILD_REGELN fehlt oder ist beschädigt — ohne Regeln wird nicht gebacken.');
  const urteil = _erscheinungsbildPruefen(module[0].roh, R);
  if (!urteil.gueltig) {
    const zeilen = urteil.verworfene.map((v) => (v.ebene || '-') + ' ' + (v.schluessel || '-') + ': ' + v.grund)
      .concat(urteil.verstoesse.map((v) => v.ebene + ' ' + v.schluessel + ': ' + v.regel + (v.wert !== undefined ? ' (' + v.wert + ')' : '')));
    throw new Error('Erscheinungsbild-Modul ' + module[0].basisname + ' verletzt die Regeln des Kerns:\n  ' + zeilen.join('\n  '));
  }
}

/* DIE ZUTATENLISTE (Spezifikation 9.8 bis 9.11, Entscheidung „Fassungs-Spur“ vom 21.09.2026, Gegenlesung Krypto 09.12.2026). Der Aufrufer
   gibt sie aus dem signierten Rezept mit: { geruest: { stand: kernStand, pruefsumme: kernPruefsumme }, zutaten: [ { art, pfad, pruefsumme } ] }.
   Hier wird sie nur auf ihre Form geprüft und in die Region AB_WERK_ZUTATENLISTE gesetzt; Prüfsummen rechnet dieser Abschnitt nicht (kein
   Krypto im Worker-Abschnitt), sie stehen schon im Rezept und der Aufrufer hat jede Zutat dagegen gehalten. Feste Muster, weil die Region
   per JSON.stringify ohne Maskierung im Kern-Skript steht: ein `</script>` in einem Pfad bräche aus. Genau die genannten Felder, damit keine
   Vertriebs-, Bestell- oder Preisangabe hineinkommt (Spezifikation 9.9). Der Kern prüft beim Lesen dasselbe, die
   Art aber nur auf ihre Form (zutatenlisteGeprueft in vivodepot.html); bekannte Arten kennt nur der Bau. Probe: tests/zutatenliste-im-depot.test.js. Ein Kern ohne die Region (ein Stand vor ihr) bleibt unberührt. */
const ZUTATENLISTE_REGION = Object.freeze({
  kennung: 'AB_WERK_ZUTATENLISTE',
  begin: '/* AB_WERK_ZUTATENLISTE:BEGIN */',
  ende: '/* AB_WERK_ZUTATENLISTE:END */',
});
const ZUTATEN_ARTEN = Object.freeze(AB_WERK_REGIONEN.map((r) => r.modulTyp).concat(['rechtsraumBauplan', APP_ANGABEN_TYP, 'grundstil', 'kiKorpus']));   // the last one only in recipes up to v1113

function zutatenlisteFormFehler(liste) {
  const objekt = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const genau = (o, schluessel) => objekt(o) && Object.keys(o).length === schluessel.length && schluessel.every((k) => Object.prototype.hasOwnProperty.call(o, k));
  const text = (w, muster) => typeof w === 'string' && w.length <= 256 && muster.test(w);
  const HEX = /^[0-9a-f]{64}$/;
  if (!genau(liste, ['geruest', 'zutaten'])) return ['genau die Felder geruest und zutaten'];
  const fehler = [];
  const g = liste.geruest;
  if (!genau(g, ['stand', 'pruefsumme'])) fehler.push('geruest: genau die Felder stand und pruefsumme');
  else {
    if (!text(g.stand, /^kern\/v[0-9]+\.html$/)) fehler.push('geruest.stand nicht in der Form kern/vNNN.html');
    if (!text(g.pruefsumme, HEX)) fehler.push('geruest.pruefsumme nicht 64 Hex-Zeichen');
  }
  if (!Array.isArray(liste.zutaten) || liste.zutaten.length > 500) return fehler.concat(['zutaten keine Liste mit höchstens 500 Einträgen']);
  liste.zutaten.forEach((z, i) => {
    if (!genau(z, ['art', 'pfad', 'pruefsumme'])) { fehler.push('zutaten[' + i + ']: genau die Felder art, pfad und pruefsumme'); return; }
    if (typeof z.art !== 'string' || !ZUTATEN_ARTEN.includes(z.art)) fehler.push('zutaten[' + i + '].art kein bekannter modulTyp');
    if (!text(z.pfad, /^[A-Za-z0-9._\/-]+$/)) fehler.push('zutaten[' + i + '].pfad mit anderen Zeichen als A-Z a-z 0-9 . _ / -');
    if (!text(z.pruefsumme, HEX)) fehler.push('zutaten[' + i + '].pruefsumme nicht 64 Hex-Zeichen');
  });
  return fehler;
}

// Die Liste aus dem Rezept, für jeden Bauweg gleich (Gateway und Auslieferungsweg): `zutaten` sind die Zutaten
// des Rezepts mit pfad und pruefsumme, `module` die daraus gelesenen Module in derselben Reihenfolge; die Art ist der modulTyp des Moduls.
function zutatenlisteAusRezept(rezept, zutaten, module) {
  if (zutaten.length !== module.length) throw new Error('Zutatenliste: ' + zutaten.length + ' Zutaten, aber ' + module.length + ' Module.');
  return {
    geruest: { stand: rezept.kernStand, pruefsumme: rezept.kernPruefsumme },
    zutaten: zutaten.map((z, i) => ({ art: module[i].roh && module[i].roh.modulTyp, pfad: z.pfad, pruefsumme: z.pruefsumme })),
  };
}

// Die Liste muss beschreiben, was eingebacken wird: je Modul genau eine Zutat mit seinem Dateinamen und seinem modulTyp.
function _zutatenlisteAufText(quelle, liste, module, datei) {
  if (liste === undefined || liste === null) return quelle;
  const fehler = zutatenlisteFormFehler(liste);
  if (fehler.length) throw new Error('Zutatenliste mit falscher Form, nicht gebaut:\n  ' + fehler.join('\n  '));
  const offen = liste.zutaten.map((z) => ({ art: z.art, name: z.pfad.split('/').pop() }));
  for (const m of module) {
    const i = offen.findIndex((z) => z.name === m.basisname && z.art === (m.roh && m.roh.modulTyp));
    if (i < 0) throw new Error('Zutatenliste nennt das Modul ' + m.basisname + ' (' + (m.roh && m.roh.modulTyp) + ') nicht, nicht gebaut.');
    offen.splice(i, 1);
  }
  if (offen.length) throw new Error('Zutatenliste nennt Zutaten, die nicht eingebacken werden: ' + offen.map((z) => z.name).join(', ') + ', nicht gebaut.');
  if (quelle.indexOf(ZUTATENLISTE_REGION.begin) < 0) return quelle;
  const sauber = {
    geruest: { stand: liste.geruest.stand, pruefsumme: liste.geruest.pruefsumme },
    // In fester Reihenfolge (Pfad, dann Art), damit jeder Bauweg dieselben Bytes backt, gleich in welcher Folge er die Module liest.
    zutaten: liste.zutaten.map((z) => ({ art: z.art, pfad: z.pfad, pruefsumme: z.pruefsumme }))
      .sort((a, b) => (a.pfad < b.pfad ? -1 : a.pfad > b.pfad ? 1 : a.art < b.art ? -1 : a.art > b.art ? 1 : 0)),
  };
  return _regionNutzlastSetzen(quelle, ZUTATENLISTE_REGION, sauber, datei);
}

/* Format-Module (22.12.2026): Trägt der Kern die Regionen, braucht das Rezept mindestens ein Format und jede Zuordnungstabelle, die der
   Kern über `formatZuordnung('<kennung>')` liest. Sonst baut das Produkt nicht: im Kern gibt es keinen Rückfall, das Produkt böte kein
   Format an, auch nicht die eigene Sicherung, und fremde Module könnten die Kennungen belegen. Ein Altkern ohne Region fragt nichts ab. */
function _formatModulePruefen(kernText, klassifiziert, datei) {
  const traegt = (modulTyp) => kernText.includes(AB_WERK_REGIONEN.find((r) => r.modulTyp === modulTyp).begin);
  const module = (modulTyp) => klassifiziert.map((m) => m.roh).filter((roh) => roh.modulTyp === modulTyp);
  // A kernel that reads the tables but lost a region is a damaged one of today, not an older one: it is refused, whatever the recipe names.
  const lost = /\bformatZuordnung\('/.test(kernText) ? ['formatEintrag', 'formatZuordnung'].filter((typ) => !traegt(typ)) : [];
  if (lost.length) throw new Error(datei + ': the kernel reads the tables of the formats but lacks the region for ' + lost.join(', ') + ', not built.');
  if (traegt('formatEintrag') && !module('formatEintrag').length) throw new Error(datei + ': dem Rezept fehlen die Format-Module (formatEintrag), nicht gebaut.');
  _formatFunctionsCheck(kernText, module('formatEintrag').concat(module('formatZuordnung')), datei, module('pruefmodul').filter((m) => m.art === 'dokumenttyp@1'), module('format'));
  if (!traegt('formatZuordnung')) return;
  // A format that imports details about a person needs its line (`personImport`) with both formats, the fields of the name and every sentence.
  if (kernText.includes('function personImportOf(') && /\bformatZuordnung\('format-angaben'\)/.test(kernText)) {
    const lines = Object.values((module('formatZuordnung').find((m) => m.zuordnung === 'format-angaben') || {}).zeilen || {}).map((z) => z && z.personImport).filter(Boolean);
    const sentences = ['same', 'other', 'otherDepot', 'open', 'asDocument', 'asMine', 'inDepot', 'inDepotNext', 'documentName'];
    const whole = (s) => s && s.nameFields && s.nameFields.given && Array.isArray(s.nameFields.family) && s.nameFields.family.length && s.nameFields.birth
      && s.document && s.document.mime && s.document.ending && sentences.every((n) => typeof (s.texts || {})[n] === 'string' && s.texts[n]);
    const open = module('formatEintrag').filter((m) => ((m.import || {}).einlesen || {}).wandler === 'person-details.import@1').map((m) => m.format)
      .filter((id) => !whole(lines.find((s) => s.own === id || s.other === id)));
    if (open.length) throw new Error(datei + ': die Angabe personImport (format-angaben) fehlt oder ist unvollständig für ' + open.sort().join(', ') + ', nicht gebaut.');
  }
  // A format with an answer needs file, question and sections complete; an unknown text or source would leave a hole in the answer.
  if (kernText.includes('function answerFileChannels(') && /\bformatZuordnung\('format-angaben'\)/.test(kernText)) {
    const table = (module('formatZuordnung').find((m) => m.zuordnung === 'format-angaben') || {}).zeilen || {};
    const text = (t) => typeof t === 'string' && !!t, all = (list, ok) => list.every(ok);
    const whole = (a) => text(a.mime) && text(a.ending) && text(a.fileBase) && text(a.fileName)
      && (!a.question || (text(a.question.field) && text(a.question.target) && !!((table[(a.question.codes || {}).format] || {})[(a.question.codes || {}).name])
        && all(['note', 'choice', 'label', 'keep'], (n) => text((a.question.texts || {})[n]))))
      && all(Object.values(a.counts || {}), (c) => c === 'ageGroups')
      && all(a.sections || [], (s) => text(s.title) && all(s.sentences || [], (t) => text(t.text)) && all(s.rows || [], (r) => text(r.text)));
    const mandatory = (z) => Array.isArray(z.pflicht) && z.pflicht.length > 0 && all(z.pflicht, text);   // without it nothing would be checked before the file is written
    const open = Object.entries(table).filter(([, z]) => z && z.answer && !(whole(z.answer) && mandatory(z))).map(([id]) => id);
    if (open.length) throw new Error(datei + ': die Angabe answer oder pflicht (format-angaben) ist unvollständig für ' + open.sort().join(', ') + ', nicht gebaut.');
  }
  const gefragt = new Set([...kernText.matchAll(/\bformatZuordnung\('([a-z0-9-]+)'/g)].map((m) => m[1]));
  for (const roh of module('formatZuordnung')) gefragt.delete(roh.zuordnung);
  if (gefragt.size) throw new Error(datei + ': dem Rezept fehlen Zuordnungstabellen (formatZuordnung), nicht gebaut: ' + [...gefragt].sort().join(', '));
}

/* THE RELEASE OF AN OUTPUT (U2-ADR-468, addendum 2026-12-23). Every format module with an export says 'none', 'pending' or { date, reason } with a real
   calendar date; two modules never share a name. The kernel keeps such an output shut (_formatReleaseReason); the build stops, so that a missing
   statement is found here and not by the person. */
function _releaseReadable(release) {
  if (release === 'none' || release === 'pending') return true;
  if (!release || typeof release !== 'object' || Object.keys(release).sort().join() !== 'date,reason') return false;
  const { date, reason } = release;
  if (typeof reason !== 'string' || !reason.trim() || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const day = new Date(date + 'T00:00:00Z');
  return !isNaN(day) && day.toISOString().slice(0, 10) === date;
}
function _formatReleasesCheck(kernText, module, datei) {
  if (!kernText.includes('function _formatReleaseReason(')) return;   // an older kernel asks for no statement
  const names = module.map((m) => m.format);
  const twice = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
  if (twice.length) throw new Error(datei + ': two format modules of the recipe carry the same name, not built: ' + twice.sort().join(', '));
  const without = module.filter((m) => m.export && !_releaseReadable(m.export.release)).map((m) => m.format);
  if (without.length) throw new Error(datei + ': format modules of the recipe do not say whether their output needs a release (`release`), not built: ' + without.sort().join(', '));
}

/* THE ROLES OF THE IMPORTS (2026-12-24). The kernel finds four imports by their role, never by their name. A module that does the work of a role has to
   name it, once per product: without it the button of the earlier app, the import of template certificates, the condition of an agreement or the messages for a whole depot
   would be gone without a word. Test: tests/format-roles.test.js. */
function _importRolesCheck(kernText, module, datei) {
  if (!kernText.includes('\nfunction importFormatWithRole(')) return;
  const work = { 'whole-depot': (i) => (i.parse || {}).wandler === 'json.parse@1', 'earlier-app': (i) => (i.parse || {}).wandler === 'earlier-app.parse@1', 'template-certificate': (i) => i.signiert === true,
    'agreement-condition': (i) => (i.erkennen || {}).wandler === 'vivodepot-vereinbarung-bedingung.erkennen@1' };
  const imports = module.filter((m) => m.modulTyp === 'formatEintrag' && m.import), wrong = [];
  for (const [role, does] of Object.entries(work)) {
    const named = imports.filter((m) => m.import.role === role && (m.import.schluessel || ['role']).includes('role'));
    const doing = imports.filter((m) => does(m.import));
    if (named.length > 1) wrong.push(role + ' named by ' + named.map((m) => m.format).join(' and '));
    for (const m of doing) if (!named.includes(m)) wrong.push(m.format + ' does not name ' + role);
  }
  // Without the keys of the other formats the reader of the earlier app does not exist at run time, and its button would be gone without a word.
  if (kernText.includes('mit.foreign')) {
    const keys = (l) => Array.isArray(l) && l.length > 0 && l.every((k) => typeof k === 'string' && k.length > 0);
    for (const m of imports.filter((x) => work['earlier-app'](x.import))) if (!keys((m.import.parse.mit || {}).foreign)) wrong.push(m.format + ' does not name the keys of other formats (foreign)');
  }
  if (wrong.length) throw new Error(datei + ': roles of the imports are missing or doubled, not built: ' + wrong.join(', '));
}
/* THE STATEMENTS A READER ASKS FOR (2026-12-23). A part of a format file names in `needs` what the module has to say (`mit`). Without one of them the
   kernel would drop the import of that format without a word, as with a format module of an earlier release. A reader that takes its places from a
   mapping (`format` and `mapping`) also needs the block `reading` of that format in format-angaben, and a row with field and area for every target the
   block names, and each `as` of a person has to be one of the `readings` the part hands out: an unknown one would lose that value without a word;
   `summaryFormat` has to be an import of the recipe. Test: tests/fhir-reader.test.js. */
function _readerStatementsCheck(kernText, module, datei) {
  const needs = {}, readings = {}, words = (list) => [...list.matchAll(/'([^']+)'/g)].map((x) => x[1]);
  const namesOf = (map) => [...((new RegExp('^( *)const ' + map + ' = \\{\\n([^]*?)\\n\\1\\};', 'm').exec(kernText) || [])[2] || '').matchAll(/^ {4}([a-z]\w*): \(/gm)].map((x) => x[1]);
  for (const m of kernText.matchAll(/'([A-Za-z0-9.-]+@\d+)': Object\.freeze\(\{ needs: Object\.freeze\(\[([^\]]*)\]\)(?:, readings: ([A-Z_]+))?/g)) { needs[m[1]] = words(m[2]); if (m[3]) readings[m[1]] = namesOf(m[3]); }
  const table = (name) => { const t = module.find((m) => m.modulTyp === 'formatZuordnung' && m.zuordnung === name); return t && t.zeilen; };
  const imports = new Set(module.filter((m) => m.modulTyp === 'formatEintrag' && m.import).map((m) => m.import.id));
  const filled = (list) => Array.isArray(list) && list.length > 0;
  const missing = [];
  for (const m of module.filter((x) => x.modulTyp === 'formatEintrag' && x.import)) {
    for (const step of Object.values(m.import)) {
      const asked = step && typeof step === 'object' && Object.prototype.hasOwnProperty.call(needs, step.wandler) ? needs[step.wandler] : [];
      const given = (step && step.mit) || {}, lack = (what) => missing.push(m.format + ': ' + what);
      for (const key of asked) if (!given[key]) lack(key);
      if (given.summaryFormat && asked.includes('summaryFormat') && !imports.has(given.summaryFormat)) lack('summaryFormat ' + given.summaryFormat);
      if (!(asked.includes('format') && asked.includes('mapping') && given.format && given.mapping)) continue;
      const reading = (((table('format-angaben') || {})[given.format] || {}).reading) || {}, rows = table((given.mapping.mit || {}).mapping);
      for (const key of ['person', 'entries']) if (!filled(reading[key])) lack('reading.' + key);
      for (const key of ['gender', 'medication']) if (!reading[key] || typeof reading[key] !== 'object') lack('reading.' + key);
      if (filled(reading.person) && readings[step.wandler]) for (const p of reading.person) if (!p || !readings[step.wandler].includes(p.as)) lack('reading.person ' + (p && p.target) + ' as ' + (p && p.as));
      const targets = (filled(reading.person) ? reading.person.map((p) => p && p.target) : []).concat(filled(reading.entries) ? reading.entries : []);
      for (const target of targets) if (!(Array.isArray(rows) && rows.some((r) => r && r.ziel === target && r.feld && r.sektor))) lack('mapping ' + target);
    }
  }
  if (missing.length) throw new Error(datei + ': format modules of the recipe lack statements that their reader needs, not built: ' + [...new Set(missing)].sort().join(', '));
}

/* The key under which depots already in people's hands keep the identifier of an original. The module of the types names it (`store`). With any other
   key the kernel would no longer recognise those originals, so nothing else is built. Test: tests/original-types-from-module.test.js. */
const ORIGINAL_STORE_SAVED = 'gepruefteIG';
// The key under which a format module names the kind of the original that it keeps (U2-ADR-533).
const MODULE_ORIGINAL_KEY = 'ig';
function _originalStoreCheck(kernText, originals, datei) {
  if (!kernText.includes('\nfunction _originalStore() {') || !originals.length) return;
  const named = originals.filter((m) => m.store !== undefined).map((m) => m.store);
  if (named.length === 1 && named[0] === ORIGINAL_STORE_SAVED) return;
  throw new Error(datei + ': exactly one check module of the types of originals (dokumenttyp@1) has to name the key of the saved identifier (store), and it has to be the one that depots carry, not built. Found: ' + (named.map(String).join(', ') || 'none'));
}
/* The types under which depots already in people's hands keep health originals. The module that names the key has to carry each of them: without its row an
   old original of that type would no longer count as a health document and would not become sensitive when the depot is opened. */
const ORIGINAL_TYPES_SAVED = Object.freeze([['lab', 'hl7.fhir.eu.laboratory'], ['lab-myhealth', 'myhealth.eu.fhir.laboratory'], ['hdr', 'hl7.fhir.eu.hdr'], ['ips', 'hl7.fhir.uv.ips']]);
/* The rows of those modules, checked as the kernel reads them (_originalTypeOfRow): there a row with a gap drops out, and a second row of a type or a
   package never counts. Both would leave a type unknown without a word, so the build stops. Test: tests/original-types-from-module.test.js. */
function _originalRowsCheck(kernText, originals, datei) {
  if (!kernText.includes('\nfunction _originalTypeOfRow(')) return;
  const text = (v) => typeof v === 'string' && v.trim() !== '', seen = new Set(), faults = [];
  const pattern = (v) => { if (!text(v) || v.length > 300) return false; try { return !new RegExp(v, 'i').test(''); } catch (e) { return false; } };
  for (const m of originals) {
    if (!Array.isArray(m.dokumenttypen) || !m.dokumenttypen.length) { faults.push(m.kennung + ': dokumenttypen'); continue; }
    m.dokumenttypen.forEach((row, i) => {
      const z = row || {}, lack = (what) => faults.push(m.kennung + '[' + i + ']: ' + what);
      if (!text(z.typ) || !/^[a-z][a-z0-9-]{0,40}$/.test(z.typ)) lack('typ');
      if (!pattern(z.profilMuster)) lack('profilMuster');
      if (!text(z.paket)) lack('paket');
      if (!text(z.beschriftung)) lack('beschriftung');
      if (!z.pdf || !text(z.pdf.kurzform)) lack('pdf.kurzform');
      if (z.mime !== undefined && !/^[a-z0-9][a-z0-9.+-]{0,63}\/[a-z0-9][a-z0-9.+-]{0,126}$/.test(z.mime)) lack('mime');
      for (const key of ['typ ' + z.typ, 'paket ' + String(z.paket).split('#')[0]]) { if (seen.has(key)) lack(key + ' named twice'); seen.add(key); }
    });
  }
  if (faults.length) throw new Error(datei + ': rows of the types of originals (dokumenttyp@1) that the kernel would drop, not built: ' + faults.join(', '));
  const missing = ORIGINAL_TYPES_SAVED.filter(([typ, name]) => !originals.some((m) => m.store && m.dokumenttypen.some((z) => z.typ === typ && z.paket.split('#')[0] === name)));
  if (missing.length) throw new Error(datei + ': the module of the health originals lacks types that depots already keep, not built: ' + missing.map(([typ]) => typ).join(', '));
}
/* A credential that the kernel only keeps for somebody (`bildungsnachweis.arten`, format-angaben) is never a health original. The same package or the same
   type in both would let it out by link and make it a medical document, so nothing is built. Test: tests/original-types-from-module.test.js. */
function _originalKeptCheck(module, originals, datei) {
  const rows = (module.find((m) => m.modulTyp === 'formatZuordnung' && m.zuordnung === 'format-angaben') || {}).zeilen || {};
  const kept = (rows.bildungsnachweis || {}).arten, name = (v) => String(v == null ? '' : v).split('#')[0].trim().replace(/\/+$/, '').toLowerCase();
  const both = originals.flatMap((m) => (Array.isArray(m.dokumenttypen) ? m.dokumenttypen : [])).filter((z) => z && (Array.isArray(kept) ? kept : [])
    .some((k) => k && ((name(z.paket) && name(z.paket) === name(k.package)) || (name(z.typ) && name(z.typ) === name(k.typ)))));
  if (both.length) throw new Error(datei + ': a type stands both in the module of the originals (dokumenttyp@1) and among the credentials that are only kept (bildungsnachweis.arten), not built: ' + both.map((z) => String(z.typ)).join(', '));
}
/* A credential that the person issues for herself names the self statement as its issuer (`iss`). crypto/sd-jwt.js knows its own signature by that one value;
   a module with another one would give out files that the app refuses on the way back, or a third party as issuer. So nothing is built (U2-ADR-457).
   Test: tests/anfrage-klartext.test.js. */
function _selfStatementCheck(kernText, module, datei) {
  if (!kernText.includes('function isSelfSigned(')) return;   // an older kernel, or one without the file for credentials
  const known = [...new Set([...kernText.matchAll(/\bnutzlast\.iss === '([^'\n]+)'/g)].map((m) => m[1]))];
  const credentials = module.filter((m) => m.modulTyp === 'formatEintrag' && m.export && m.export.kompakt === true);
  if (known.length !== 1) throw new Error(datei + ': the issuer of an own credential is not readable in crypto/sd-jwt.js, not built.');
  const wrong = credentials.filter((m) => ((((m.export.baue || {}).mit || {}).huelle) || {}).iss !== known[0]).map((m) => m.format);
  if (wrong.length) throw new Error(datei + ': format modules name another issuer (iss) than the self statement of crypto/sd-jwt.js, not built: ' + wrong.sort().join(', '));
}
/* The names under which the built kernel lists a reader, a writer or a stream: its own three tables and the tables of the format files. */
function _readersAndWritersOf(kernText) {
  const names = new Set();
  const add = (part) => { for (const m of part.matchAll(/'([A-Za-z0-9.-]+@\d+)':/g)) names.add(m[1]); for (const m of part.matchAll(/(?:fruehereKennungen|earlierIds): Object\.freeze\(\[([^\]]*)\]\)/g)) for (const n of m[1].matchAll(/'([^']+)'/g)) names.add(n[1]); };
  for (const table of ['FORMAT_LESER', 'STROM_LESER', 'FORMAT_SCHREIBER']) {
    const from = kernText.indexOf('\nconst ' + table + ' = Object.freeze({');
    if (from >= 0) add(kernText.slice(from, kernText.indexOf('\n});', from)));
  }
  add(kernText.slice(kernText.indexOf('/* FORMAT-CODE:BEGIN'), kernText.indexOf('/* FORMAT-CODE:END */')));
  return names;
}
/* Every function that a format module of the recipe names (`wandler`, `getter`, `scan`) must exist: in the kernel or in a format file of the recipe
   (region FORMAT-CODE). Otherwise the kernel would drop the format at run time without a word. A kernel without the region is older. */
function _formatFunctionsCheck(kernText, module, datei, originals, named = []) {
  const from = kernText.indexOf('/* FORMAT-CODE:BEGIN');
  if (from < 0) return;
  const known = new Set([...kernText.matchAll(/^  "([A-Za-z0-9.-]+@\d+)":/gm)].map((m) => m[1]));
  for (const m of kernText.slice(from, kernText.indexOf('/* FORMAT-CODE:END */', from)).matchAll(/'([A-Za-z0-9.-]+@\d+)':/g)) known.add(m[1]);
  const missing = new Set();
  const walk = (x) => {
    if (!x || typeof x !== 'object') return;
    for (const [key, value] of Object.entries(x)) {
      if ((key === 'wandler' || key === 'getter' || key === 'scan') && typeof value === 'string') { if (!known.has(value)) missing.add(value); } else walk(value);
    }
  };
  module.forEach(walk);
  // The readers and writers that a format module of the recipe names (`leser`, `innererLeser`, `schreiber`), under their name of today or an earlier one.
  const spoken = kernText.includes('...FORMAT_FUNCTIONS.streams,') ? _readersAndWritersOf(kernText) : null;
  if (spoken) for (const m of named) for (const key of ['leser', 'innererLeser', 'schreiber']) {
    if (typeof m[key] === 'string' && !spoken.has(m[key].trim())) missing.add(m[key]);
  }
  _formatReleasesCheck(kernText, module.filter((m) => m.modulTyp === 'formatEintrag'), datei);
  if (kernText.includes('\nfunction originalTypes() {') && known.has('original-ablegen.erkennen@1') && !originals.some((m) => Array.isArray(m.dokumenttypen) && m.dokumenttypen.length)) {
    throw new Error(datei + ': the recipe has no check module that names the types of originals (dokumenttyp@1), not built. Without it a medical document would be read into fields and its original lost.');
  }
  _originalStoreCheck(kernText, originals, datei);
  _originalRowsCheck(kernText, originals, datei);
  _originalKeptCheck(module, originals, datei);
  _selfStatementCheck(kernText, module, datei);
  // The formats that the kernel itself calls by their role: without one of them a link could not be opened and a signature not checked.
  const calls = [...kernText.matchAll(/_calledFormat(?:If)?\('([A-Za-z]+)', '([a-z-]+)'\)/g)], asked = [...new Set(calls.map((m) => m[1]))];
  const filled = ((module.find((m) => m.modulTyp === 'formatZuordnung' && m.zuordnung === 'format-angaben') || {}).zeilen || {})['called-formats'] || {};
  const empty = asked.filter((role) => !Object.prototype.hasOwnProperty.call(filled, role) || typeof filled[role] !== 'string' || !/^[a-z0-9-]+$/.test(filled[role]));
  if (empty.length) throw new Error(datei + ': format-angaben, called-formats: no format for the role ' + empty.join(', ') + ', not built.');
  // The format has to know every task that is asked of its role; a misspelt or swapped name would only show when the person opens a link.
  const there = new Set([...kernText.matchAll(/(?:^|[{,]) *['"]([a-z0-9-]+\.[a-z0-9-]+)['"]:/gm)].map((m) => m[1]));
  const unknown = [...new Set(calls.map((m) => filled[m[1]] + '.' + m[2]).filter((name) => !there.has(name)))].sort();
  if (unknown.length) throw new Error(datei + ': format-angaben, called-formats: no function ' + unknown.join(', ') + ', not built.');
  _remoteStationCheck(kernText, module, datei);
  if (missing.size) throw new Error(datei + ': format modules of the recipe name functions that neither the kernel nor a format file provides, not built: ' + [...missing].sort().join(', '));
  _readerStatementsCheck(kernText, module, datei);
  _importRolesCheck(kernText, module, datei);
}

/* WHAT A REMOTE STATION MAY NAME (2026-12-24). The row `remote-station` says which sign-in, which transport and which scopes the kernel admits.
   An empty or misspelt list would turn away every station the person chose, and a scope with `*` would admit more than sending a document.
   Test: tests/austausch-senden-kern.test.js. */
function _remoteStationCheck(kernText, module, datei) {
  if (!kernText.includes('\nfunction _remoteStationKnows(')) return;
  const row = ((module.find((m) => m.modulTyp === 'formatZuordnung' && m.zuordnung === 'format-angaben') || {}).zeilen || {})['remote-station'] || {};
  const kinds = { signIn: /^[a-z0-9-]+$/, transport: /^[a-z0-9-]+$/, scopes: /^system\/[A-Z][A-Za-z]+\.[a-z]+$/ };
  const wrong = Object.keys(row).filter((k) => !Object.prototype.hasOwnProperty.call(kinds, k)).map((k) => k + ' is unknown');
  for (const [kind, form] of Object.entries(kinds)) {
    const list = row[kind];
    if (!Array.isArray(list) || !list.length) wrong.push(kind + ' is empty');
    else for (const x of list) if (typeof x !== 'string' || !form.test(x)) wrong.push(kind + ' names ' + x);
  }
  if (wrong.length) throw new Error(datei + ': format-angaben, remote-station: ' + wrong.join(', ') + ', not built.');
}

/* DIE SCHUTZLISTE DER PDF-PRÜFUNG (23.12.2026). Welche Namen ein PDF aktiv machen, steht im Format-Modul (format-angaben, `pdf.immerAktiv`).
   Hier steht ihre vollständige Fassung zum Vergleich: fehlt dem Modul ein Eintrag, trägt es einen anderen oder einen mehr, oder bringt ein zweites
   Modul dieselbe Tabelle mit, baut das Produkt nicht. Wer die Liste ändert, ändert Modul und diese Zeile zusammen. In den Kern kommen nur
   Anzahl und Prüfsumme (CRC-32); daran erkennt er zur Laufzeit eine lückenhafte oder beschädigte Liste und behandelt dann jedes PDF als
   aktiv. Ein Kern ohne die Stelle bleibt unverändert, ein Kern ohne den Platz der Zuordnungen behält die leere Vorgabe. */
const PDF_SCHUTZLISTE_VOLL = 'AcroForm=felder\nImportData=formular\nJS=skript\nJavaScript=skript\nLaunch=programm\nRichMedia=aktion\nSubmitForm=formular';
const PDF_SCHUTZLISTE_STELLE = /^const PDF_SCHUTZLISTE_SOLL = ([^\n]*);$/gm;
function _crc32Text(text) {
  let c = 0xFFFFFFFF;
  for (const b of new TextEncoder().encode(text)) { c ^= b; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); }
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function _pdfSchutzlisteAufText(text, klassifiziert, datei) {
  const stellen = [...text.matchAll(PDF_SCHUTZLISTE_STELLE)];
  if (!stellen.length && !/\bPDF_SCHUTZLISTE_SOLL\b/.test(text)) return text;
  if (stellen.length !== 1) throw new Error(datei + ': die Vorgabe der PDF-Schutzliste steht nicht genau einmal im Kern, nicht gebaut.');
  if (!text.includes(AB_WERK_REGIONEN.find((r) => r.modulTyp === 'formatZuordnung').begin)) return text;
  const tabellen = klassifiziert.map((m) => m.roh).filter((roh) => roh.modulTyp === 'formatZuordnung' && roh.zuordnung === 'format-angaben');
  if (tabellen.length !== 1) throw new Error(datei + ': die Tabelle format-angaben kommt ' + tabellen.length + '-mal im Rezept vor, nicht gebaut.');
  const pdf = (tabellen[0].zeilen && tabellen[0].zeilen.pdf) || {};
  const liste = pdf.immerAktiv && typeof pdf.immerAktiv === 'object' ? pdf.immerAktiv : {};
  if (Object.keys(liste).sort().map((n) => n + '=' + liste[n]).join('\n') !== PDF_SCHUTZLISTE_VOLL) {
    throw new Error(datei + ': die Schutzliste der PDF-Prüfung (format-angaben, pdf.immerAktiv) ist nicht vollständig oder verändert, nicht gebaut.');
  }
  if (typeof pdf.anhangBeziehung !== 'string' || !/^[A-Za-z]+$/.test(pdf.anhangBeziehung)) throw new Error(datei + ': die Beziehung der PDF-Anhänge (format-angaben, pdf.anhangBeziehung) fehlt, nicht gebaut.');
  const soll = JSON.stringify({ anzahl: PDF_SCHUTZLISTE_VOLL.split('\n').length, pruefsumme: _crc32Text(PDF_SCHUTZLISTE_VOLL) });
  if (stellen[0][1] !== 'null' && stellen[0][1] !== soll) throw new Error(datei + ': der Kern trägt schon eine andere Vorgabe der PDF-Schutzliste, nicht gebaut.');
  return text.replace(PDF_SCHUTZLISTE_STELLE, () => 'const PDF_SCHUTZLISTE_SOLL = ' + soll + ';');
}

/* The signs of the boxes in a PDF (format-angaben, `pdf.boxes`), the same way as the protective list above: the full version stands here for
   comparison, the core gets number and checksum. The crossed box marks the chosen answer, so a swapped pair would turn a declaration around;
   it is not built. A core without the place stays unchanged. */
const PDF_BOXES_FULL = 'check=☑\ncross=☒\nempty=☐';
const PDF_BOXES_PLACE = /^const PDF_BOXES_EXPECTED = ([^\n]*);$/gm;
function _pdfBoxesIntoText(text, klassifiziert, datei) {
  const places = [...text.matchAll(PDF_BOXES_PLACE)];
  if (!places.length && !/\bPDF_BOXES_EXPECTED\b/.test(text)) return text;
  if (places.length !== 1) throw new Error(datei + ': the place for the boxes of a PDF is not exactly once in the core, not built.');
  if (!text.includes(AB_WERK_REGIONEN.find((r) => r.modulTyp === 'formatZuordnung').begin)) return text;
  const tables = klassifiziert.map((m) => m.roh).filter((roh) => roh.modulTyp === 'formatZuordnung' && roh.zuordnung === 'format-angaben');
  if (tables.length !== 1) throw new Error(datei + ': the table format-angaben is ' + tables.length + ' times in the recipe, not built.');
  const boxes = ((tables[0].zeilen || {}).pdf || {}).boxes;
  const given = boxes && typeof boxes === 'object' && !Array.isArray(boxes) ? boxes : {};
  if (Object.keys(given).sort().map((n) => n + '=' + given[n]).join('\n') !== PDF_BOXES_FULL) {
    throw new Error(datei + ': the signs of the boxes in a PDF (format-angaben, pdf.boxes) are missing, doubled, swapped or changed, not built.');
  }
  const expected = JSON.stringify({ anzahl: PDF_BOXES_FULL.split('\n').length, pruefsumme: _crc32Text(PDF_BOXES_FULL) });
  if (places[0][1] !== 'null' && places[0][1] !== expected) throw new Error(datei + ': the core already expects other boxes, not built.');
  return text.replace(PDF_BOXES_PLACE, () => 'const PDF_BOXES_EXPECTED = ' + expected + ';');
}

/* Jede Inhaltstabelle, die der Kern über `inhaltAusModul('<kennung>', …)` liest, braucht ein Modul im Rezept, das sie füllt
   (22.12.2026). Fehlt eines, baut das Produkt nicht: im Kern gibt es keinen Rückfall, und ohne die Umzugsgruppen ließe sich kein
   älteres Depot heben. Die Kennungen kommen aus dem Kern-Text, hier steht keine Liste. Ein Altkern ohne Steckplatz fragt nichts ab. */
function _inhaltKennungen(text) { return new Set([...text.matchAll(/\binhaltAusModul\('([a-z0-9-]+)'/g)].map((m) => m[1])); }
function _zuordnungKennungen(text) { return new Set([...text.matchAll(/\bformatZuordnung\('([a-z0-9-]+)'/g)].map((m) => m[1])); }
function _tabellenDerAusgabe(modul) {
  const huelle = modul.export && modul.export.baue && modul.export.baue.mit && modul.export.baue.mit.huelle;
  return Object.values(huelle || {}).map((s) => s && s.tabelle).filter((t) => typeof t === 'string');
}
/* A DOCUMENT THE RECIPE OFFERS IS WHOLE (24.12.2026). For every document module of the recipe: its steps, every text its blocks take from the document
   file (`einleitungAus`, `texteAus`), the opening sentence, and every text around it (title, origin, confirmation, note on the form, foot) exist and are
   not empty; no document stands in two files. A place of a text is exactly `satz`, `dokument` with `teil` or, for the title, `titel`; a text is words or a
   list of words, an opening is words. A place that names no text says so with null, where a document may do without one. The kernel does not offer an incomplete document; the build says so first. → names of the gaps */
function _documentGaps(engines, rows, modules) {
  const words = (w) => typeof w === 'string' && w.trim() !== '', filled = (w) => (Array.isArray(w) ? w.length > 0 && w.every(words) : words(w)), gaps = [], texts = {};
  for (const m of modules) if (m.modulTyp === 'dokumente') for (const [name, d] of Object.entries(m.dokumente || {})) { if (Object.hasOwn(texts, name)) gaps.push('document ' + name + ' in two files'); texts[name] = d || {}; }
  const offered = Object.assign({}, ...modules.map((m) => m.dokumentModule).filter((d) => d && typeof d === 'object'));
  const sentences = modules.filter((m) => m.modulTyp === 'textsatz' && m.texte && typeof m.texte === 'object').map((m) => m.texte);
  const said = (key, is) => { const all = sentences.filter((t) => Object.hasOwn(t, key)).map((t) => t[key]); return all.length > 0 && all.every(is); };
  const own = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : undefined);
  const named = (w, at, is = filled, title = false) => {
    const keys = w && typeof w === 'object' && !Array.isArray(w) ? Object.keys(w).sort().join() : '';
    if (keys === 'satz' && words(w.satz)) { if (!said('strings:' + w.satz + '.text', is)) gaps.push(at + ' ' + w.satz); } else if (keys === 'dokument,teil' && words(w.dokument) && words(w.teil)) { if (!is(own(own(texts, w.dokument), w.teil))) gaps.push(at + ' ' + w.dokument + '.' + w.teil); } else if (!(title && keys === 'titel' && w.titel === true)) gaps.push(at + ' names no text');
  };
  const framed = (o, at) => {
    if (!o || typeof o !== 'object') { gaps.push(at + ' dokAusgabe'); return; }
    named(o.h1, at + '.h1', filled, true);
    for (const key of ['fussText', 'toolbarHinweis']) named(o[key], at + '.' + key);
    if (o.herkunftText !== null) named(o.herkunftText, at + '.herkunftText');
    if (Array.isArray(o.unterschriften) && o.unterschriften.length) o.unterschriften.forEach((u, i) => named(u, at + '.unterschriften[' + i + ']')); else gaps.push(at + '.unterschriften');
    if (!Object.hasOwn(o, 'extra')) return;
    named((o.extra || {}).text, at + '.extra.text');
    if ((o.extra || {}).titel !== null) named((o.extra || {}).titel, at + '.extra.titel');
  };
  for (const row of rows) if (Object.hasOwn(offered, row.id)) framed(row.dokAusgabe, row.id);
  for (const engine of Object.values(engines)) {
    if (!engine || !Object.hasOwn(offered, engine.modul)) continue;
    const document = own(texts, engine.schrittsatz) || {}, plan = modules.map((m) => own(own(m.typen, engine.typ), 'bauplan')).find((b) => Array.isArray(b) && b.length);
    const steps = plan || document.steps || [];
    if (engine.schrittsatz && (!Array.isArray(steps) || !steps.length)) gaps.push(engine.modul + ' steps');
    if (engine.opening === 'sentence') named(engine.sentence, engine.modul + '.sentence', words);
    const blocks = (offered[engine.modul].abschnitte || []).flatMap((a) => (a && a.bloecke) || []);
    // A line with both boxes prints the words of the form beside them; they are texts of the document, not of the assistant.
    if (blocks.some((b) => b && (b.typ === 'auswahlPaar' || b.typ === 'auswahlPaarGruppe'))) for (const answer of ['ja', 'nein']) if (!words(own(own(offered[engine.modul].texte, 'answers'), answer))) gaps.push(engine.modul + ' texte.answers.' + answer);
    for (const block of blocks) for (const key of ['einleitungAus', 'texteAus']) {
      const from = block[key];
      if (from && !filled(from.feld ? own((Array.isArray(steps) ? steps : []).find((s) => s && s.feld && s.feld.id === from.feld), from.teil) : own(document, from.teil))) gaps.push(engine.modul + ' ' + key + ' ' + [from.teil, from.feld].filter(Boolean).join(' '));
    }
  }
  return gaps;
}
/* FIELDS OVER ROLES (24.12.2026): the core asks for the kind of an instrument, the former address lines, the code fields and the name of a dissolved area
   by what a module says. Without the statement it shows and writes nothing, so a recipe that leaves one out is not built.
   Test: one that is not public. */
function _fieldRolesCheck(text, modules, datei) {
  const word = (w) => typeof w === 'string' && w !== '';
  const content = (id) => (modules.find((m) => m.modulTyp === 'inhalt' && m.inhalt === id) || {}).eintraege;
  const flow = content('vorsorge-ablauf') || {}, page = content('bereich-ablauf') || {}, places = flow.orte || {}, faults = [];
  if (text.includes('function instrumentTypeField(')) {
    for (const k of ['bereich', 'liste', 'standFeld']) if (!word(places[k])) faults.push('vorsorge-ablauf orte.' + k);
    const areas = modules.flatMap((m) => (Array.isArray(m.eintraege) ? m.eintraege : Object.entries(m.bereiche || {}).map(([id, a]) => ({ ...a, id }))));
    for (const area of areas.filter((a) => a && a.id === places.bereich && Array.isArray(a.sektionen))) {
      const list = area.sektionen.flatMap((s) => s.felder || []).find((f) => f.id === places.liste), role = (area.rollen || {}).instrumentTypUnterfeld;
      if (list && !(word(role) && (list.unterFelder || []).some((u) => u.id === role))) faults.push(area.id + ' rollen.instrumentTypUnterfeld');
    }
  }
  if (text.includes('.otherRole')) {
    const documents = Object.assign({}, ...modules.map((m) => m.dokumentModule || {}));
    for (const [k, e] of Object.entries(flow.motoren || {})) if (((documents[e.modul] || {}).texte || {}).rolleAndere && !word(e.otherRole)) faults.push('vorsorge-ablauf motoren.' + k + '.otherRole');
  }
  if (text.includes('_BEREICH_ORTE.anschriftAlt') && !(Array.isArray((page.orte || {}).anschriftAlt) && page.orte.anschriftAlt.length === 2 && page.orte.anschriftAlt.every(word))) faults.push('bereich-ablauf orte.anschriftAlt');
  if (text.includes('_BEREICH_ORTE.kinder') && !word((page.orte || {}).kinder)) faults.push('bereich-ablauf orte.kinder');
  if (text.includes('_BEREICH_ABLAUF.codeFields') && !(page.codeFields && Object.values(page.codeFields).every((c) => /^[a-z0-9-]+$/.test(c)))) faults.push('bereich-ablauf codeFields');
  if (text.includes('_BEREICH_ABLAUF.hintBehindInfo') && !(Array.isArray(page.hintBehindInfo) && page.hintBehindInfo.every((h) => h && word(h.liste) && word(h.unterfeld)))) faults.push('bereich-ablauf hintBehindInfo');
  if (text.includes('_BEREICH_ABLAUF.personGaps')) {
    // Without a detail marked as core, or with a document that asks for a detail nobody describes, a sheet could be made that names the person incompletely.
    const gaps = page.personGaps || {}, described = (k) => Object.hasOwn(gaps, k) && !!gaps[k] && word(gaps[k].text) && (gaps[k].address === true || (Array.isArray(gaps[k].anyOf) && gaps[k].anyOf.length > 0 && gaps[k].anyOf.every(word)));
    if (!Object.keys(gaps).some((k) => described(k) && gaps[k].core === true)) faults.push('bereich-ablauf personGaps without a core detail');
    for (const d of Object.values(content('vorsorge-dokumente') || {})) {
      const sheet = (d && d.dokAusgabe) || {};
      if (sheet.kernGate !== undefined && sheet.kernGate !== false && !(Array.isArray(sheet.kernGate) && sheet.kernGate.length)) faults.push('vorsorge-dokumente ' + d.id + '.kernGate');
      for (const k of [].concat(Array.isArray(sheet.kernGate) ? sheet.kernGate : [], sheet.lueckenFelder || [])) if (!described(k)) faults.push('bereich-ablauf personGaps.' + k + ' (' + d.id + ')');
    }
  }
  // A period of working days has no date without the weekdays that do not count.
  if (text.includes('function _arbeitsfreieWochentage(') && /"P[0-9]+WERKTAGE"/.test(JSON.stringify(modules))) {
    for (const m of modules.filter((x) => x.modulTyp === 'rechtsraum')) if (!Array.isArray((m.regeln || {}).arbeitsfreieWochentage)) faults.push('rechtsraum ' + m.rechtsraum + ' regeln.arbeitsfreieWochentage');
  }
  if (text.includes('_BEREICH_ABLAUF.supplies')) {
    // A supply that is not whole would vanish from the page, or show a sentence with an open place.
    const whole = (r) => !!r && r.perPersonAndDay > 0 && r.days > 0 && /^[A-Za-z]+$/.test(r.amountPlaceholder || '')
      && ['title', 'sentence', 'person', 'persons', 'derived', 'entered', 'source'].every((n) => word((r.texts || {})[n]));
    if (!Array.isArray(page.supplies)) faults.push('bereich-ablauf supplies');
    else page.supplies.forEach((r, i) => { if (!whole(r)) faults.push('bereich-ablauf supplies[' + i + ']'); });
  }
  if (text.includes('_BEREICH_ABLAUF.dissolvedAreas')) {
    for (const id of new Set(modules.flatMap((m) => (m.modulTyp === 'feldUmzuege' && m.aufgeloest) || []))) if (!word(((page.dissolvedAreas || {})[id] || {}).satz)) faults.push('bereich-ablauf dissolvedAreas.' + id);
  }
  if (faults.length) throw new Error(datei + ': statements about roles of fields missing or invalid (' + [...new Set(faults)].join(', ') + '), not built.');
}
/* The tables by which files of earlier versions are read are history (24.12.2026): the names those files carry do not change any more. A row that is missing,
   doubled or swapped would leave a statement of an older file unseen, so the content is compared with a fixed checksum. A NEW stage of the schema is a
   reason to renew it, never a wish to change an old row: length and checksum of JSON.stringify(eintraege). Test: tests/upgrade-steps-from-module.test.js. */
const ALTBESTAND_PRUEFSUMMEN = Object.freeze({
  'altbestand-stufen': Object.freeze({ zeichen: 8566, pruefsumme: 3064403355 }),
  'lese-altbestand': Object.freeze({ zeichen: 1663, pruefsumme: 557053024 }),
});
function _altbestandPruefen(gefragt, klassifiziert, datei) {
  for (const [kennung, soll] of Object.entries(ALTBESTAND_PRUEFSUMMEN)) {
    if (!gefragt.has(kennung)) continue;
    const texte = klassifiziert.filter(({ roh }) => roh.modulTyp === 'inhalt' && roh.inhalt === kennung).map(({ roh }) => JSON.stringify(roh.eintraege));
    if (texte.length !== 1 || texte[0].length !== soll.zeichen || _crc32Text(texte[0]) !== soll.pruefsumme) {
      throw new Error(datei + ': the table ' + kennung + ' for files of earlier versions is changed, doubled or a row is missing, not built.');
    }
  }
}
function _inhaltModulePruefen(kernText, klassifiziert, datei) {
  const gefragt = _inhaltKennungen(kernText);
  // Eine Tabelle, die ein Format-Modul nennt (`tabelle` in der Beschreibung seiner Ausgabe), gehört ebenso ins Rezept, wenn der Text Formate trägt.
  if (kernText.includes('/* AB_WERK_FORMAT_EINTRAEGE:BEGIN */')) for (const { roh } of klassifiziert) if (roh.modulTyp === 'formatEintrag') for (const k of _tabellenDerAusgabe(roh)) gefragt.add(k);
  for (const { roh } of klassifiziert) {
    if (roh.modulTyp === 'inhalt' && roh.eintraege && Object.keys(roh.eintraege).length) gefragt.delete(roh.inhalt);
  }
  if (gefragt.size) throw new Error(datei + ': dem Rezept fehlen Inhalts-Module, nicht gebaut: ' + [...gefragt].sort().join(', '));
  _altbestandPruefen(_inhaltKennungen(kernText), klassifiziert, datei);
  _fieldRolesCheck(kernText, klassifiziert.map((m) => m.roh).filter(Boolean), datei);
  // Umschrift: aus ihr entstehen gespeicherte Kennungen. Ohne die Angabe hießen Felder vorhandener Dateien anders.
  if (kernText.includes('_SPRACH_RAHMEN.umschrift') && !klassifiziert.some(({ roh }) => roh.modulTyp === 'inhalt' && roh.inhalt === 'sprach-rahmen'
      && roh.eintraege && roh.eintraege.umschrift && Object.keys(roh.eintraege.umschrift).length)) {
    throw new Error(datei + ': im Modul sprach-rahmen fehlt die Angabe umschrift, nicht gebaut');
  }
  // The mark of a sensitive line that is not printed states something: without its own character in the appearance nothing is built.
  if (kernText.includes("uiGlyph('sensitive')")) {
    const looks = klassifiziert.map((m) => m.roh).filter((roh) => roh.modulTyp === 'erscheinungsbild');
    const own = ({ glyphs: g }) => !!g && typeof g.sensitive === 'string' && !!g.sensitive.trim() && !Object.keys(g).some((k) => k !== 'sensitive' && g[k] === g.sensitive);
    if (!looks.length || !looks.every(own)) throw new Error(datei + ': the appearance lacks its own character for a sensitive line (glyphs.sensitive), not built');
  }
  // The size of a QR image: a missing measure, or one below the floor of the core (QR_CELL_MIN), would silently be drawn at the floor.
  if (kernText.includes("function qrBildTag(qr, mass,")) {
    const asked = [...new Set(['qrCell', ...[...kernText.matchAll(/\bqrBildTag\(\w+, '(\w+)'/g)].map((m) => m[1])])];
    const floor = Number((/\bconst QR_CELL_MIN = (\d+);/.exec(kernText) || [])[1]);
    if (!(floor > 0)) throw new Error(datei + ': the core lacks the smallest size of a QR image (QR_CELL_MIN), not built');
    for (const { roh } of klassifiziert.filter((m) => m.roh.modulTyp === 'erscheinungsbild')) {
      const missing = asked.filter((n) => !(roh.measures && Number.isInteger(roh.measures[n]) && roh.measures[n] >= floor));
      if (missing.length) throw new Error(datei + ': the appearance lacks the size of a QR image (measures: ' + missing.join(', ') + ', at least ' + floor + '), not built');
    }
  }
  // Symbol sizes, sizes of the logo and of the sign of a standard, and the line to write on: named in the core, given by the appearance. Without
  // one of them a symbol would silently take another size, or a document would have no line for the signature.
  if (kernText.includes('function uiWritingLine(')) {
    const names = (re) => [...kernText.matchAll(re)].flatMap((m) => m.slice(1));
    const asked = [...new Set([...names(/'(icon[A-Z][A-Za-z]*)'/g), ...names(/\buiSizeAttrs\('(\w+)', '(\w+)'\)/g), ...names(/\buiWritingLine\('(\w+)'\)/g)])];
    for (const { roh } of klassifiziert.filter((m) => m.roh.modulTyp === 'erscheinungsbild')) {
      const missing = asked.filter((n) => !(roh.measures && Number.isFinite(roh.measures[n]) && roh.measures[n] > 0));
      if (missing.length) throw new Error(datei + ': the appearance lacks measures (measures: ' + missing.join(', ') + '), not built');
      if (!(roh.glyphs && typeof roh.glyphs.writingLine === 'string' && roh.glyphs.writingLine.trim())) throw new Error(datei + ': the appearance lacks the line to write on (glyphs.writingLine), not built');
      // The characters that point on and back stand between the parts of a path and at the end of a button.
      const pointers = ['previous', 'next'].filter((n) => kernText.includes("uiGlyph('" + n + "')") && !(typeof roh.glyphs[n] === 'string' && roh.glyphs[n].trim()));
      if (pointers.length) throw new Error(datei + ': the appearance lacks characters (glyphs: ' + pointers.join(', ') + '), not built');
      // The characters that stand in for those a PDF font does not have, chosen by their width.
      const sheetFont = (roh.pdf && roh.pdf.schrift) || {};
      const widths = names(/_pdfWidthSigns\('(\w+)'\)/g).filter((n) => !(typeof sheetFont[n] === 'string' && sheetFont[n].trim()));
      if (widths.length) throw new Error(datei + ': the appearance lacks characters for measuring (pdf.schrift.' + [...new Set(widths)].join(', pdf.schrift.') + '), not built');
    }
  }
  // Feld-Umzüge: ein Modul mit leerer Liste ist eine Aussage des Rezepts, ein fehlendes Modul nicht (ältere Depots blieben ungehoben).
  if (kernText.includes('/* AB_WERK_FELD_UMZUEGE:BEGIN */') && !klassifiziert.some(({ roh }) => roh.modulTyp === 'feldUmzuege' && Array.isArray(roh.umzuege))) {
    throw new Error(datei + ': dem Rezept fehlt das Modul der Feld-Umzüge, nicht gebaut');
  }
  // Bereichs-Katalog: aus ihm bildet der Kern die eingebauten Bereichs-Kennungen. Ohne ihn wäre keine reserviert. Ein Kern mit eigener Liste fragt nichts ab.
  if (kernText.includes('const BEREICH_IDS_EINGEBAUT = Object.freeze(Object.keys(')
      && !klassifiziert.some(({ roh }) => roh.modulTyp === 'bereicheNativ' && roh.bereiche && Object.keys(roh.bereiche).length)) {
    throw new Error(datei + ': dem Rezept fehlt der Bereichs-Katalog (bereicheNativ), nicht gebaut');
  }
}

/* RIEGEL AM FERTIGEN TEXT (23.12.2026): Gemessen wird das Erzeugnis, nicht die Modulliste. Jeder Platz, für den das Rezept ein Modul bringt,
   trägt im fertigen Text genau diese Module; jede Tabelle, die der Text über inhaltAusModul oder formatZuordnung liest, steht gefüllt darin.
   Ein Platz, den der Bau übergeht, bliebe sonst still leer, und ein älteres Depot erschiene ohne seine Angaben. */
function _platzInhalt(text, region, datei) {
  const { innenStart, innenEnde } = _regionSpanne(text, region, datei);
  const literal = text.slice(innenStart, innenEnde).trim().slice((_regionLinksseite(region) + ' = ').length, -1);
  if (literal === region.nativerWert) return [];
  let wert;
  try { wert = JSON.parse(literal); } catch (e) { throw new Error(datei + ': Platz ' + region.kennung + ' ist im fertigen Text nicht lesbar, nicht gebaut.'); }
  return Array.isArray(wert) ? wert : wert === null ? [] : [wert];
}
function _fertigenTextPruefen(fertig, klassifiziert, datei) {
  for (const today of AB_WERK_REGIONEN) {
    const soll = klassifiziert.filter((m) => m.region === today), region = _regionAsNamedIn(fertig, today);
    if (!soll.length || fertig.indexOf(region.begin) < 0) continue;
    const ist = _platzInhalt(fertig, region, datei);
    if (!ist.length) throw new Error(datei + ': Platz ' + region.kennung + ' ist im fertigen Text leer, das Rezept nennt ' + soll.map((m) => m.basisname).join(', ') + ', nicht gebaut.');
    if (JSON.stringify(ist) !== JSON.stringify(soll.map((m) => _asReadToday(m.roh)))) throw new Error(datei + ': Platz ' + region.kennung + ' trägt im fertigen Text nicht die Module des Rezepts, nicht gebaut.');
  }
  const gelesen = (modulTyp) => {
    const region = AB_WERK_REGIONEN.find((r) => r.modulTyp === modulTyp);
    return fertig.indexOf(region.begin) < 0 ? null : _platzInhalt(fertig, region, datei);
  };
  const inhalte = gelesen('inhalt'), zuordnungen = gelesen('formatZuordnung');
  const fehlt = inhalte === null ? [] : [..._inhaltKennungen(fertig)].filter((k) => !inhalte.some((m) => m && m.inhalt === k && m.eintraege && Object.keys(m.eintraege).length));
  if (zuordnungen !== null) {
    for (const k of _zuordnungKennungen(fertig)) if (!zuordnungen.some((m) => m && m.zuordnung === k)) fehlt.push(k);
  }
  if (fehlt.length) throw new Error(datei + ': Tabellen im fertigen Text leer, nicht gebaut: ' + fehlt.sort().join(', '));
  _modulAngabenPruefen(fertig, (inhalte || []).concat(zuordnungen || []), datei, klassifiziert.map((m) => m.roh));
}

/* ANGABEN, OHNE DIE EINE TABELLE NICHT GENÜGT (23.12.2026): die Tabelle ist da, die eine Zeile darin fehlt. Liest der Text die Form des Systems
   einer Kennungsart oder die Plätze der Bereichsseite, muss das Rezept sie nennen. Sonst wiese die Anwendung jedes Rechtsraum-Modul mit
   Kennungsarten ab, und kein Bereich trüge eine Gliederung. */
const DATE_PATTERN_LETTERS = Object.freeze({ JJJJ: 'year', MM: 'month', TT: 'day', hh: 'hour', mm: 'minute', ss: 'second' });
/* The endings that a file out of an answer may have in the reading app (format-angaben, answer.fileTypes): none of them is run by a browser. */
const ANSWER_FILE_ENDINGS = Object.freeze(['json', 'xml', 'csv']);
/* The highest value of each limit that protects (`productLimit` in the kernel): a module may shorten it, never lengthen it. 366 days: ETSI TS 119 475,
   GEN-5.2.4-08, at most 12 months. */
const PRODUCT_LIMITS_MOST = Object.freeze({ linkValidDays: 7, recipientCodeValidHours: 24, versionStatementMostDays: 90, registrationMostDays: 366 });
function _modulAngabenPruefen(text, module, datei, wholeRecipe = []) {
  // A kernel without the region of the format tables is an older one, also a delivered one, and is built as before (_formatModulePruefen refuses a damaged one).
  const hasFormatRegion = text.includes(AB_WERK_REGIONEN.find((r) => r.modulTyp === 'formatZuordnung').begin);
  const documents = wholeRecipe.filter((m) => m && m.modulTyp === 'logikModul');
  if (text.includes("formatAngaben('kennungsarten')")) {
    const tabelle = module.find((m) => m && m.modulTyp === 'formatZuordnung' && m.zuordnung === 'format-angaben');
    const form = ((tabelle && tabelle.zeilen && tabelle.zeilen.kennungsarten) || {}).systemForm;
    let passt = typeof form === 'string' && form.startsWith('^') && form.endsWith('$');
    if (passt) { try { new RegExp(form); } catch (_) { passt = false; } }
    if (!passt) throw new Error(datei + ': die Form der Kennungssysteme (format-angaben, kennungsarten.systemForm) fehlt oder ist ungültig, nicht gebaut.');
  }
  // Wörter, für die der Kern keinen Ersatz trägt: das Wort vor der Fachnummer (ohne Ziffer, sonst läse der Kern eine andere Nummer), das Wort im
  // Dateinamen eines Kreises ohne Kennung und die Quelle eines Imports, dessen Datei keine nennt.
  const angaben = module.find((m) => m && m.modulTyp === 'formatZuordnung' && m.zuordnung === 'format-angaben');
  for (const [zeile, feld, form] of [['depotdatei', 'fachKennung', /^[^\d\n"<>]{1,20}$/], ['depotdatei', 'kreisOhneKennung', /^[A-Za-z0-9]{1,20}$/],
    ['pdf', 'quelleOhneAngabe', /\S/]]) {
    if (!text.includes("formatAngaben('" + zeile + "')." + feld)) continue;
    const wert = ((angaben && angaben.zeilen && angaben.zeilen[zeile]) || {})[feld];
    if (typeof wert !== 'string' || !form.test(wert)) throw new Error(datei + ': die Angabe ' + zeile + '.' + feld + ' (format-angaben) fehlt oder ist ungültig, nicht gebaut.');
  }
  // The names of the sheets of the PDF library, and the range of ISO 3166-1 that never goes out: without it no country would, with a wrong one a wrong one could.
  if (text.includes('function _sheetNameKnown(')) {
    const names = ((angaben && angaben.zeilen && angaben.zeilen.pdf) || {}).sheetNames;
    if (!Array.isArray(names) || !names.length || !names.every((n) => typeof n === 'string' && /^[a-z0-9-]{1,30}$/.test(n))) throw new Error(datei + ': die Angabe pdf.sheetNames (format-angaben) fehlt oder ist ungültig, nicht gebaut.');
  }
  // What the patient summary and the calendar ask of their rows. Without the list of sentences no language counts; without a name a code or a word would be missing.
  if (text.includes('function neededSentences(')) {
    const rows = (angaben && angaben.zeilen) || {}, row = (name) => rows[name] || {}, summary = row('fhir-ips'), declared = summary.declarations ? row(summary.declarations) : null, lack = [];
    const word = (v) => typeof v === 'string' && v.trim() !== '', words = (l) => Array.isArray(l) && l.length > 0 && l.every(word);
    if (!words(summary.sentences)) lack.push('fhir-ips.sentences');
    if (!word(summary.wanderingTerms)) lack.push('fhir-ips.wanderingTerms');
    if (declared && !words(declared.sentences)) lack.push(summary.declarations + '.sentences');
    if (!word(row('fhir').andereBeziehungText)) lack.push('fhir.andereBeziehungText');
    for (const [name, role] of Object.entries(row('vertretung').rollen || {})) if (role.code && !word(role.sentence)) lack.push('vertretung.rollen.' + name + '.sentence');
    const named = (summary.abschnitte || []).flatMap((z) => [z.ueberschrift, z.leer]).concat(Object.values(summary.representation || {}).flatMap((z) => Object.values(z)),
      declared ? (declared.umfang || []).map((z) => z.satz).concat(Object.values(declared.forms || {}), Object.values(declared.together || {})) : []);
    const listed = new Set([].concat(summary.sentences || [], (declared && declared.sentences) || []));
    for (const key of named) if (!listed.has(key)) lack.push('sentence ' + key);
    if (lack.length) throw new Error(datei + ': statements of the patient summary are missing (format-angaben), not built: ' + [...new Set(lack)].join(', '));
  }
  if (text.includes("kernel.productText('icalendar', 'calendar')") && !/^[A-Za-z]\w*$/.test(((((angaben && angaben.zeilen) || {}).icalendar || {}).texte || {}).calendar || '')) {
    throw new Error(datei + ': die Angabe icalendar.texte.calendar (format-angaben) fehlt oder ist ungültig, nicht gebaut.');
  }
  if (text.includes("kernel.productText('csv', 'separator')")) {
    // The sign between two cells is a habit of the language. A language without one that the reader knows would give a file that nobody opens.
    const name = (((((angaben && angaben.zeilen) || {}).csv || {}).texte) || {}).separator;
    if (!/^[A-Za-z]\w*$/.test(name || '')) throw new Error(datei + ': die Angabe csv.texte.separator (format-angaben) fehlt oder ist ungültig, nicht gebaut.');
    const lack = wholeRecipe.filter((m) => m && m.modulTyp === 'textsatz' && m.texte && ![',', ';', '\t', '|'].includes(m.texte['strings:' + name + '.text'])).map((m) => m.sprache);
    if (lack.length) throw new Error(datei + ': dem Sprachmodul (' + lack.join(', ') + ') fehlt das Trennzeichen für CSV (strings:' + name + '.text), nicht gebaut.');
  }
  if (text.includes('function _countryUserAssigned(')) {
    let range = null;
    try { range = new RegExp(((angaben && angaben.zeilen && angaben.zeilen['country-codes']) || {}).userAssigned || '('); } catch (_) { /* reported below */ }
    if (!range || !['AA', 'QM', 'QZ', 'XA', 'XZ', 'ZZ'].every((c) => range.test(c)) || ['DE', 'QA', 'AB', 'ZA'].some((c) => range.test(c))) throw new Error(datei + ': die Angabe country-codes.userAssigned (format-angaben) fehlt oder ist ungültig, nicht gebaut.');
  }
  // Without an interval the product would never remind of a backup and never warn of expiry.
  if (text.includes("inhaltAusModul('product-intervals'")) {
    const intervals = (module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'product-intervals') || {}).eintraege || {};
    const missing = [...new Set([...text.matchAll(/\bproductInterval\('([A-Za-z]+)'\)/g)].map((m) => m[1]))].filter((n) => !(Number.isInteger(intervals[n]) && intervals[n] > 0));
    if (missing.length) throw new Error(datei + ': intervals missing or invalid (product-intervals: ' + missing.join(', ') + '), not built.');
    const wide = [...new Set([...text.matchAll(/\bproductLimit\('([A-Za-z]+)'\)/g)].map((m) => m[1]))].filter((n) => !(Number.isInteger(intervals[n]) && intervals[n] > 0 && intervals[n] <= PRODUCT_LIMITS_MOST[n]));
    if (wide.length) throw new Error(datei + ': limits missing, invalid or too high (product-intervals: ' + wide.join(', ') + '), not built.');
  }
  /* The certificates of the publishers of the official templates. A template without its certificate would silently not be offered (the core skips it),
     so every template of the recipe needs one. Whether a certificate is genuine is not decided here: the core checks it against its own anchor. */
  if (text.includes("inhaltAusModul('official-template-certificates'")) {
    const all = module.filter((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'official-template-certificates'), certs = (all[0] || {}).eintraege || {};
    const has = (k) => typeof k === 'string' && Object.hasOwn(certs, k), faults = [];
    if (all.length !== 1) faults.push(all.length ? 'more than one module' : 'module');
    for (const [k, v] of Object.entries(certs)) if (typeof v !== 'string' || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(v)) faults.push(k);
    for (const m of wholeRecipe) for (const [n, t] of Object.entries((m && m.standardVorlagen) || {})) if (t && t.templateJws && !has('vivodepot') && !has(t.behoerde)) faults.push('no certificate for ' + n);
    if (faults.length) throw new Error(datei + ': certificates of the official templates missing or invalid (official-template-certificates: ' + faults.join(', ') + '), not built.');
  }
  /* The official code list that the person loads (`official` at its entry): without the reader, the pin or a text the way would be gone without a word, and two
     such lists would leave none. A recipe without an official list offers none. */
  if (text.includes('\nfunction officialList() {')) {
    const all = module.filter((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'code-listen').flatMap((m) => (Array.isArray(m.eintraege) ? m.eintraege : [])).filter((l) => l && l.official);
    const o = (all[0] || {}).official, word = (v) => typeof v === 'string' && /^[a-z0-9-]+$/.test(v);
    if (all.length > 1 || (o && !(word(o.format) && text.includes("'" + o.format + ".read':") && word(o.texts) && /^\d{4}-\d{2}-\d{2}$/.test(o.published)
      && Number.isInteger(o.size) && o.size > 0 && /^[0-9a-f]{64}$/.test(o.sha256)))) {
      throw new Error(datei + ': the official code list names its reader, pin or texts not or twice (code-listen, official), not built.');
    }
  }
  /* The reading app offers a file out of an answer only with a type from this table. Only file types that no browser runs are allowed in it. */
  if (text.includes("formatAngaben('answer').fileTypes")) {
    const types = (((module.find((m) => m && m.modulTyp === 'formatZuordnung' && m.zuordnung === 'format-angaben') || {}).zeilen || {}).answer || {}).fileTypes;
    const good = types && typeof types === 'object' && !Array.isArray(types) && Object.keys(types).length > 0
      && Object.entries(types).every(([type, ending]) => ANSWER_FILE_ENDINGS.includes(ending) && /^[a-z]+\/[a-z0-9.+-]+$/.test(type) && !/html|svg|script|xhtml/.test(type));
    if (!good) throw new Error(datei + ': types of a file in an answer missing or not allowed (format-angaben, answer.fileTypes), not built.');
  }
  // A meaning without a field would leave the name or the date of birth out of a document without a word.
  if (text.includes('_BEREICH_ABLAUF.personFields')) {
    const fields = ((module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'bereich-ablauf') || {}).eintraege || {}).personFields || {};
    const missing = [...new Set([...text.matchAll(/\bperson(?:Field\(|Value\([^\n]*?, )'([A-Za-z]+)'\)/g)].map((m) => m[1]))].filter((n) => !(typeof fields[n] === 'string' && fields[n]));
    if (missing.length) throw new Error(datei + ': fields of the person missing (bereich-ablauf, personFields: ' + missing.join(', ') + '), not built.');
  }
  /* Grounds of a representation and row filters (23.12.2026): the kernel reads a missing scope as „nothing allowed“ and a missing filter as
     „no row“. A recipe must therefore state both for every entry, so that a gap stops the build and never reaches a person. */
  const eintraege = (kennung) => module.filter((m) => m && m.modulTyp === 'inhalt' && m.inhalt === kennung).flatMap((m) => Object.entries(m.eintraege || {}));
  const liste = (w) => Array.isArray(w) && w.length > 0;
  if (text.includes("inhaltAusModul('representation-grounds'")) {
    const offen = eintraege('representation-grounds').filter(([, g]) => !g || typeof g.satz !== 'string' || !g.satz || typeof g.asInstrument !== 'boolean'
      || typeof g.asGround !== 'boolean' || !(g.scope === 'all' || (liste(g.scope) && g.scope.every((b) => typeof b === 'string' && b)))).map(([k]) => k);
    if (offen.length) throw new Error(datei + ': Grundlagen der Vertretung ohne Umfang oder unvollständig (representation-grounds): ' + offen.join(', ') + ', nicht gebaut.');
  }
  if (text.includes("inhaltAusModul('acting-person'")) {
    // Without these the footer of a document would not say that somebody acted for another person.
    const teile = Object.fromEntries(eintraege('acting-person'));
    const offen = ['footer', 'exportWithoutName'].flatMap((u) => ['vollmacht', 'gesetzlich', 'ohne'].filter((k) => !(teile[u] && teile[u][k] && typeof teile[u][k].satz === 'string' && teile[u][k].satz)).map((k) => u + '.' + k));
    for (const u of ['mark', 'pill', 'modeLabel']) if (!(teile[u] && teile[u].ohne && typeof teile[u].ohne.satz === 'string' && teile[u].ohne.satz)) offen.push(u);
    for (const u of ['dataField', 'mode']) if (typeof teile[u] !== 'string' || !teile[u]) offen.push(u);
    // The own depot keeps its mode; one name for this mode and the view to read is refused in _quickViewCheck.
    if (teile.mode === 'anker') offen.push('mode');
    // The word stands in every depot ever saved. Another word would show those entries as made by the person themselves.
    if (teile.storedValue !== 'unter-vollmacht') offen.push('storedValue');
    if (offen.length) throw new Error(datei + ': Texte zum Handeln für eine andere Person fehlen (acting-person): ' + offen.join(', ') + ', nicht gebaut.');
  }
  if (text.includes("inhaltAusModul('representation-rules'")) {
    const wort = (w) => typeof w === 'string' && w !== '';
    const r = Object.fromEntries(eintraege('representation-rules'));
    const da = {
      document: r.document && wort(r.document.persons) && wort(r.document.until),
      overview: Array.isArray(r.overview) && r.overview.length > 0 && r.overview.every((o) => o && o.when && wort(o.field) && wort(o.labels)),
      offer: Array.isArray(r.offer) && r.offer.every((o) => o && o.when && Object.keys(o.when).length && wort(o.satz)),
      proof: r.proof && wort(r.proof.field) && r.proof.text && wort(r.proof.text.satz),
    };
    const offen = Object.keys(da).filter((k) => !da[k]);
    if (offen.length) throw new Error(datei + ': Regeln der Vertretung unvollständig (representation-rules): ' + offen.join(', ') + ', nicht gebaut.');
  }
  if (text.includes('function _deadLinkNote(')) {
    // The sentence beside the official wording: a template without it would show a dead link as if it worked.
    const notes = Object.fromEntries(eintraege('vorsorge-regeln')).deadLinkNotes;
    const offen = !notes || typeof notes !== 'object' || Array.isArray(notes) ? ['deadLinkNotes'] : Object.entries(notes).filter(([, n]) => !n || typeof n.satz !== 'string' || !n.satz).map(([id]) => 'deadLinkNotes.' + id);
    if (offen.length) throw new Error(datei + ': Hinweise zu toten Verweisen fehlen (vorsorge-regeln): ' + offen.join(', ') + ', nicht gebaut.');
  }
  if (text.includes('_ENGINE_OPENINGS')) {
    // An engine the module does not describe would leave a document empty; a person without particulars would lose them in the data set.
    const wort = (w) => typeof w === 'string' && w !== '';
    const teile = Object.fromEntries(eintraege('vorsorge-ablauf'));
    const offen = Object.entries(teile.motoren || {}).filter(([, d]) => !d || !wort(d.modul) || !wort(d.typ) || !['area', 'row', 'rowById'].includes(d.source)
      || !['sentence', 'lines'].includes(d.opening) || (d.fields && !(liste(d.fields) && d.fields.every((f) => f && wort(f.field))))).map(([k]) => 'motoren.' + k);
    // The kernel asks for an engine by its feature; exactly one has to carry each (24.12.2026). The one that names representatives needs a row filter that
    // names exactly its kind of document: with a misspelt kind a power of attorney for the bank would be the only one that the filter does not judge.
    const motoren = Object.entries(teile.motoren || {}).filter(([, d]) => d), mit = (test) => motoren.filter(([, d]) => test(d));
    const einer = { 'source area': (d) => d.source === 'area', represents: (d) => d.represents, decisionsSection: (d) => d.decisionsSection };
    for (const [k, test] of Object.entries(einer)) if (mit(test).length !== 1) offen.push('motoren: ' + k + ' (' + mit(test).length + ' statt 1)');
    for (const [k, d] of mit((x) => x.source === 'area')) {
      if (d.hidesSteps !== true) offen.push('motoren.' + k + '.hidesSteps');
      if (!wort(d.decisionsSection)) offen.push('motoren.' + k + '.decisionsSection');
    }
    const zeilenfilter = Object.fromEntries(eintraege('list-row-filters'));
    for (const [k, d] of mit((x) => x.represents)) {
      const filter = zeilenfilter[d.represents];
      if (d.source !== 'rowById') offen.push('motoren.' + k + '.source');
      if (eintraege('list-row-filters').length && !(filter && liste(filter.instrument) && filter.instrument.includes(d.typ))) offen.push('motoren.' + k + '.typ nicht im Zeilenfilter ' + d.represents);
    }
    // A document that opens with a sentence needs that sentence, and every piece of its own particulars; a missing one would print a sentence with a gap.
    const textQuelle = (q) => !!q && (wort(q.satz) || (wort(q.dokument) && wort(q.teil)));
    for (const [k, d] of mit((x) => x.opening === 'sentence')) {
      if (!textQuelle(d.sentence)) offen.push('motoren.' + k + '.sentence');
      if (d.particulars) for (const p of ['placeholder', 'born', 'bornYear', 'livingAt']) if (!textQuelle(d.particulars[p])) offen.push('motoren.' + k + '.particulars.' + p);
    }
    for (const [k, d] of motoren) {
      if (!d.button || !wort(d.button.satz) || (d.source === 'rowById') !== (d.button.place === 'row')) offen.push('motoren.' + k + '.button');
      if (motoren.some(([n, e]) => n !== k && e.typ === d.typ)) offen.push('motoren.' + k + '.typ doppelt');
    }
    for (const [k, a] of Object.entries(teile.assistenten || {})) if (!a || !motoren.some(([, d]) => d.typ === a.typ)) offen.push('assistenten.' + k + '.typ');
    if (!Object.keys(teile.assistenten || {}).length) offen.push('assistenten');
    const bedingungen = new Set(motoren.map(([, d]) => d.condition).filter(wort));
    for (const m of new Set(module.concat(wholeRecipe).filter((x) => x && x.modulTyp === 'situation'))) {
      for (const [id, s] of Object.entries(m.situationen || {})) for (const b of (s && s.bloecke) || []) if (b && b.bedingung !== undefined && !bedingungen.has(b.bedingung)) offen.push('condition ' + b.bedingung + ' (' + id + ')');
    }
    for (const [, dok] of eintraege('vorsorge-dokumente')) {
      const motor = dok && teile.motoren && teile.motoren[dok.generator];
      if (dok && dok.generator && !motor) offen.push('motoren.' + dok.generator);
      if (motor && dok.instrumentTyp !== motor.typ) offen.push('motoren.' + dok.generator + '.typ passt nicht zu ' + dok.id);
    }
    if (text.includes('function _documentFrameFilled(')) offen.push(..._documentGaps(teile.motoren || {}, eintraege('vorsorge-dokumente').map(([, d]) => d).filter(Boolean), [...new Set(module.concat(wholeRecipe).filter(Boolean))]));
    if (!teile.erbfolge || !wort(teile.erbfolge.persons)) offen.push('erbfolge.persons');
    if (!teile.documentPerson || !liste(teile.documentPerson.full) || !wort(teile.documentPerson.date) || !wort(teile.documentPerson.year)) offen.push('documentPerson');
    // Without the kind, the entry of a power of attorney for the bank would point to one for treatment.
    if (!teile.standardRows) offen.push('standardRows');
    for (const [k, d] of Object.entries(teile.standardRows || {})) if (!d || !wort(d.instrument) || !wort(d.kind)) offen.push('standardRows.' + k);
    if (!teile.orte || !wort(teile.orte.artFeld)) offen.push('orte.artFeld');
    if (offen.length) throw new Error(datei + ': Angaben zu den Dokument-Motoren fehlen (vorsorge-ablauf): ' + offen.join(', ') + ', nicht gebaut.');
  }
  if (text.includes("inhaltAusModul('row-references'")) {
    const wort = (w) => typeof w === 'string' && w !== '';
    const offen = eintraege('row-references').filter(([, d]) => !d || !wort(d.area) || !wort(d.list) || !d.where || !Object.keys(d.where).length || !Object.values(d.where).every(wort)
      || !d.fallback || !wort(d.fallback.satz) || !d.empty || !wort(d.empty.satz)).map(([k]) => k);
    if (offen.length) throw new Error(datei + ': Verweise auf eine Zeile ohne Liste, Bedingung oder Text (row-references): ' + offen.join(', ') + ', nicht gebaut.');
  }
  if (text.includes("inhaltAusModul('list-row-filters'")) {
    const filter = eintraege('list-row-filters');
    const offen = filter.filter(([, f]) => !f || typeof f !== 'object' || !Object.keys(f).length || !Object.values(f).every(liste)).map(([k]) => k);
    if (!filter.length) offen.push('kein Filter');
    if (offen.length) throw new Error(datei + ': Zeilenfilter fehlen oder sind leer (list-row-filters): ' + offen.join(', ') + ', nicht gebaut.');
  }
  // Each check procedure the core asks a length for needs its table: without it every number would count as wrong.
  if (text.includes("inhaltAusModul('number-lengths'")) {
    const tables = Object.fromEntries(eintraege('number-lengths')), asked = [...new Set([...text.matchAll(/\b_NUMBER_LENGTHS\.(\w+)/g)].map((m) => m[1]))];
    const good = (t) => t && typeof t === 'object' && Object.keys(t).length > 0 && Object.entries(t).every(([c, n]) => /^[A-Z]{2}$/.test(c) && Number.isInteger(n) && n > 4 && n < 35);
    const offen = asked.filter((k) => !good(tables[k]));
    if (offen.length) throw new Error(datei + ': lengths per country missing or invalid (number-lengths): ' + offen.join(', ') + ', not built.');
  }
  // The tones of the depots of other people: each needs its name in the texts and its colour in the appearance, or two depots would look alike.
  if (text.includes("inhaltAusModul('depot-tones'")) {
    const tones = module.filter((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'depot-tones').flatMap((m) => m.eintraege || []);
    if (!tones.length || new Set(tones.map((t) => t && t.id)).size !== tones.length || !tones.every((t) => t && /^[a-z]+$/.test(t.id) && /^[A-Za-z]+$/.test(t.satz || ''))) throw new Error(datei + ': tones of the depots missing or invalid (depot-tones), not built.');
  }
  // The words are compared with the password in lower case: an entry with a capital letter would never match.
  if (text.includes("inhaltAusModul('common-passwords'")) {
    const words = module.filter((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'common-passwords').flatMap((m) => m.eintraege || []);
    if (!words.length || !words.every((w) => typeof w === 'string' && w !== '' && w === w.toLowerCase())) throw new Error(datei + ': common passwords missing or not in lower case (common-passwords), not built.');
  }
  if (text.includes("inhaltAusModul('reserved-names'")) {
    // Without the names a module from outside could take over a situation or an assistant of the product.
    const names = Object.fromEntries(eintraege('reserved-names'));
    const offen = ['situationen', 'wizards'].filter((k) => !liste(names[k]) || !names[k].every((n) => typeof n === 'string' && n !== ''));
    if (offen.length) throw new Error(datei + ': reservierte Namen fehlen (reserved-names): ' + offen.join(', ') + ', nicht gebaut.');
  }
  // The same for the entries of the people list and the parts of an address: a missing name would drop a stored part.
  if (text.includes('_BEREICH_ABLAUF.personEntries')) {
    const flow = (module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'bereich-ablauf') || {}).eintraege || {};
    const { fields = {}, registerNames = {} } = flow.personEntries || {}, address = flow.addressFields || {}, named = (w) => typeof w === 'string' && w !== '';
    const missing = [...new Set([...text.matchAll(/\bentry(?:Field\(|Value\([^\n]*?, )'([A-Za-z]+)'\)/g)].map((m) => m[1]))].filter((n) => !named(fields[n]) || !named(registerNames[fields[n]]));
    missing.push(...['street', 'number', 'postcode', 'town'].filter((n) => !named(address[n]) || !named(registerNames[address[n]])));
    if (new Set(Object.values(address)).size !== Object.keys(address).length) missing.push('addressFields (one name twice)');
    // Every field of the form must be stored, except the four below (a field with such a name but another type is no exception);
    // `keptKeys` are stored without a field of the form. Every name must belong to the form, and each mark must sit on the field
    // that stored depots carry it on: on another field a tick set earlier would be lost, and the person would not count as withheld.
    const notStored = { gender: 'auswahl', institution: 'ref', nichtMitgeben: 'checkbox', verstorben: 'checkbox' };
    const keptKeys = ['fachrichtung', 'notariatsnummer'], markFields = { withhold: 'nichtMitgeben', deceased: 'verstorben' };
    const { formFields = [], stored = [], further = [] } = flow.personEntries || {}, ids = formFields.map((f) => f && f.id);
    if (!ids.length || !ids.every(named) || new Set(ids).size !== ids.length || new Set(stored).size !== stored.length) missing.push('formFields or stored');
    missing.push(...formFields.filter((f) => f && !(Object.prototype.hasOwnProperty.call(notStored, f.id) && notStored[f.id] === f.typ)).map((f) => f.id).concat(keptKeys).filter((id) => !stored.includes(id)).map((id) => 'stored ' + id));
    missing.push(...[...further, ...Object.keys(registerNames), 'name'].filter((id) => !ids.includes(id)).map((id) => 'formFields ' + id));
    missing.push(...Object.keys(markFields).filter((mark) => formFields.filter((f) => f && f.mark === mark).map((f) => f.id + ' ' + f.typ).join() !== markFields[mark] + ' checkbox').map((mark) => 'mark ' + mark));
    // What an authority may ask for is a list of the module: every name has to be one of the field register. The keys of earlier depots and
    // the root of the texts belong to it: without them a former date of birth would stay invisible.
    const { requestable = [], previousKeys = [], textKey } = flow.personEntries || {}, registered = Object.values(registerNames);
    if (!requestable.length || new Set(requestable).size !== requestable.length || !requestable.every((n) => registered.includes(n))) missing.push('requestable');
    if (!previousKeys.length || !previousKeys.every((p) => Array.isArray(p) && p.length === 2 && p.every(named) && ids.includes(p[1]))) missing.push('previousKeys');
    if (!named(textKey)) missing.push('textKey');
    if (missing.length) throw new Error(datei + ': fields of a person entry or an address missing (bereich-ablauf, personEntries, addressFields: ' + missing.join(', ') + '), not built.');
  }
  // The two endings of the file of a wallet credential, signed and not: without them it would go out under a wrong name.
  if (text.includes("_fileNamePart('credential-handover', 'endings'")) {
    const row = ((module.find((m) => m && m.modulTyp === 'formatZuordnung' && m.zuordnung === 'format-angaben') || {}).zeilen || {})['credential-handover'];
    if (row && !['signed', 'unsigned'].every((k) => typeof (row.endings || {})[k] === 'string' && row.endings[k])) throw new Error(datei + ': format-angaben, credential-handover: endings incomplete, not built.');
  }
  // The groups of the navigation, and the subfields an earlier import stored under their former key.
  if (text.includes('_BEREICH_ABLAUF.groups')) {
    const flow = (module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'bereich-ablauf') || {}).eintraege || {};
    const { groups = [], cluster = {}, subfieldsKeptUnderFormerKey: kept = [] } = flow, ids = groups.map((g) => g && g.id), missing = [];
    if (!ids.length || new Set(ids).size !== ids.length || !groups.every((g) => g && typeof g.id === 'string' && g.id && g.id !== 'module' && typeof g.satz === 'string' && g.satz)) missing.push('groups');
    missing.push(...Object.entries(cluster).filter(([, g]) => !ids.includes(g)).map(([area]) => 'cluster.' + area));
    const former = new Set(((module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'kennungs-zuordnung') || {}).eintraege || []).filter((m) => m && m.istUnterfeld).map((m) => m.kennungAlt));
    if (!kept.length || !kept.every((k) => former.has(k))) missing.push('subfieldsKeptUnderFormerKey');
    if (missing.length) throw new Error(datei + ': groups of areas or former subfields incomplete (bereich-ablauf: ' + missing.join(', ') + '), not built.');
  }
  // A kind of input without its line would be stored as typed, without a word: every kind that the kernel or
  // any module of the recipe names needs one, also a module of a kind that is not read here (the areas).
  if (text.includes('_BEREICH_ABLAUF.inputTypes')) {
    const rules = ((module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'bereich-ablauf') || {}).eintraege || {}).inputTypes || {};
    const used = new Set([...text.matchAll(/\beingabeTyp: '([A-Za-z]+)'/g)].map((m) => m[1]));
    const collect = (value) => {
      if (!value || typeof value !== 'object') return;
      if (typeof value.eingabeTyp === 'string' && value.eingabeTyp) used.add(value.eingabeTyp);
      Object.values(value).forEach(collect);
    };
    module.concat(wholeRecipe).forEach(collect);
    const whole = (r) => !!r && ['keep', 'single', 'none'].includes(r.spaces) && ['keep', 'lower', 'upper'].includes(r.letters);
    const missing = [...used].filter((n) => !whole(Object.prototype.hasOwnProperty.call(rules, n) ? rules[n] : null)).sort();
    if (missing.length) throw new Error(datei + ': kinds of input without a rule (bereich-ablauf, inputTypes: ' + missing.join(', ') + '), not built.');
  }
  // Without the years of a date (dateYears) every date would be refused as not plausible, also when a file is read.
  if (text.includes('_BEREICH_ABLAUF.dateYears')) {
    const years = ((module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'bereich-ablauf') || {}).eintraege || {}).dateYears || {};
    const missing = ['born', 'earliest', 'yearsAhead'].filter((n) => !(Number.isInteger(years[n]) && years[n] > 0));
    if (missing.length || years.earliest > years.born) throw new Error(datei + ': years of a date missing or invalid (bereich-ablauf, dateYears: ' + (missing.join(', ') || 'earliest after born') + '), not built.');
  }
  // The roles that a module fills with its own ids: without them nothing would be suggested, ticked, marked or opened, without a word.
  if (text.includes('_BEREICH_ABLAUF.occasions')) {
    const flow = (module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'bereich-ablauf') || {}).eintraege || {};
    const named = (w) => typeof w === 'string' && w !== '', ids = (w) => Array.isArray(w) && w.length > 0 && w.every(named) && new Set(w).size === w.length;
    const { occasions = {}, events = {}, helpTopics = {}, geburt = {}, lifeSituationByCivilStatus: situations } = flow;
    const axis = new Set(module.filter((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'ereignis-achse').flatMap((m) => m.eintraege || []).flatMap((e) => (e && e.ereignisse) || []));
    const topics = new Set(wholeRecipe.filter((m) => m && m.modulTyp === 'hilfeThemen').flatMap((m) => m.themen || []).map((t) => t && t.id));
    const missing = ['start', 'neverSuggested', 'sensitivePreselected'].filter((n) => !ids(occasions[n])).map((n) => 'occasions.' + n);
    if (ids(occasions.start) && ids(occasions.neverSuggested) && occasions.start.some((id) => occasions.neverSuggested.includes(id))) missing.push('occasions.start names one of neverSuggested');
    missing.push(...['civilStatus', 'death'].filter((n) => !axis.has(events[n])).map((n) => 'events.' + n));
    if (!ids(events.attachedField) || !events.attachedField.every((n) => axis.has(n))) missing.push('events.attachedField');
    if (!named(geburt.assistent)) missing.push('geburt.assistent');
    if (!axis.has(geburt.ereignis)) missing.push('geburt.ereignis');
    if (!situations || typeof situations !== 'object' || Array.isArray(situations) || !Object.keys(situations).length || !Object.values(situations).every(named)) missing.push('lifeSituationByCivilStatus');
    missing.push(...['password', 'storage'].filter((n) => !named(helpTopics[n]) || (topics.size > 0 && !topics.has(helpTopics[n]))).map((n) => 'helpTopics.' + n));
    if (missing.length) throw new Error(datei + ': roles without a valid id (bereich-ablauf: ' + missing.join(', ') + '), not built.');
  }
  // A direction without its word would vanish from the page about standards.
  if (text.includes('_STANDARDS_SEITE_MODUL.directions')) {
    const page = (module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'standards-seite') || {}).eintraege || {}, words = page.directions || {};
    const missing = [...new Set((page.standards || []).flatMap((s) => s.richtung || []))].filter((r) => !(Object.prototype.hasOwnProperty.call(words, r) && typeof words[r] === 'string' && words[r]));
    if (missing.length || !page.directions) throw new Error(datei + ': directions without a word (standards-seite, directions: ' + missing.join(', ') + '), not built.');
  }
  // A scanned document (`scan`) without its field, its short name or a text of the dialog would be an import without a button, a source or a label.
  if (text.includes('function scanFormats(') && /\bformatZuordnung\('format-angaben'\)/.test(text)) {
    const names = ['button', 'file', 'apply', 'applied', 'failed', 'pagesMissing', 'noImageReader', 'person', 'entries'];
    for (const [id, line] of Object.entries((angaben && angaben.zeilen) || {}).filter(([, z]) => z && z.scan)) {
      const missing = ['feld', 'kurzname', 'textSeparator'].filter((k) => typeof line[k] !== 'string' || !line[k].trim()).concat(names.filter((n) => !(line.texts || {})[n]).map((n) => 'texts.' + n));
      if (missing.length) throw new Error(datei + ': die Angabe ' + id + '.' + missing.join(', ' + id + '.') + ' (format-angaben) fehlt oder ist ungültig, nicht gebaut.');
    }
  }
  // A format that lets the person choose the language (`sprache`) has a dialog of its own, and this dialog also asks for the name and the date of
  // birth. Without `exportDialog` the file would go out past it, without a word.
  if (text.includes('.exportDialog === true') && /\bformatZuordnung\('format-angaben'\)/.test(text)) {
    const without = Object.entries((angaben && angaben.zeilen) || {}).filter(([, z]) => z && z.sprache !== undefined && z.exportDialog !== true).map(([id]) => id);
    if (without.length) throw new Error(datei + ': die Angabe ' + without.join('.exportDialog, ') + '.exportDialog (format-angaben) fehlt oder ist ungültig, nicht gebaut.');
  }
  // The sentences around a format: why its reader does not take a file, the title of a due date, how an answer names its fields. Without them the
  // person would see nothing, or an entry of a calendar without its title.
  if (hasFormatRegion && text.includes('formatAngaben(format).rejections')) {
    const lines = Object.values((angaben && angaben.zeilen) || {}), named = (t) => typeof t === 'string' && !!t.trim(), missing = [];
    for (const [, reason] of text.matchAll(/\brejected: '([a-z-]+)'/g)) if (!lines.some((z) => z && z.rejections && named(z.rejections[reason]))) missing.push('rejections.' + reason);
    for (const reason of ['signiert-pruefung-fehlt', 'offenlegung-verschachtelt']) if (text.includes("'" + reason + "'") && !lines.some((z) => z && z.checkRejections && named(z.checkRejections[reason]))) missing.push('checkRejections.' + reason);
    // The person of an output gets the name and the language from the functions that the module names; both must be there.
    if (text.includes("formatAngaben('output-person')")) for (const k of ['nameFunction', 'languageFunction']) {
      const name = ((angaben && angaben.zeilen['output-person']) || {})[k];
      if (!named(name) || !text.includes("'" + name + "':")) missing.push('output-person.' + k);
    }
    // The gate for the name and the date of birth (U2-ADR-107) says with these texts what is missing; an empty window would say nothing.
    if (text.includes('_outputPersonWay().texte')) for (const k of ['personTitle', 'personText', 'nameTitle', 'nameText', 'bornTitle', 'bornText', 'complete']) {
      if (!named((((angaben && angaben.zeilen['output-person']) || {}).texte || {})[k])) missing.push('output-person.texte.' + k);
    }
    // The form of a format module is public and signed: with any other key the modules that people already have would be refused.
    if (text.includes("formatAngaben('module-form')") && ((angaben && angaben.zeilen['module-form']) || {}).originalKind !== MODULE_ORIGINAL_KEY) missing.push('module-form.originalKind');
    // What the output of a module may be: data formats, never a page, a picture with a script or a script. Without the list no output module is taken in.
    if (text.includes("_outputAllowed('outputKinds'")) {
      const form = (angaben && angaben.zeilen['module-form']) || {}, all = (list, ok) => Array.isArray(list) && list.length > 0 && list.every((v) => typeof v === 'string' && ok(v));
      if (!all(form.outputKinds, (v) => /^(?:[a-z]+\/[a-z0-9.-]+|\+[a-z]+)$/.test(v) && !/html|svg|script/.test(v))) missing.push('module-form.outputKinds');
      if (!all(form.outputEndings, (v) => /^[a-z0-9]{1,10}$/.test(v) && !/^(?:[xs]?html?|svgz?|[cm]?js)$/.test(v))) missing.push('module-form.outputEndings');
    }
    // The letters of a date pattern of a module: with others the modules that people already have would be refused or write another date.
    if (text.includes('function _datePatternLetters() {')) {
      const parts = ((angaben && angaben.zeilen['module-form']) || {}).dateParts || {};
      if (Object.keys(DATE_PATTERN_LETTERS).some((w) => parts[w] !== DATE_PATTERN_LETTERS[w]) || Object.keys(parts).some((w) => !/^[A-Za-z]{1,6}$/.test(w)
        || !Object.values(DATE_PATTERN_LETTERS).includes(parts[w]) || Object.keys(parts).some((x) => x !== w && x.startsWith(w)))) missing.push('module-form.dateParts');
    }
    // What a format could not take over is said with its sentences.
    const entry = module.concat(wholeRecipe).find((m) => m && m.modulTyp === 'formatEintrag' && m.format === 'sd-jwt-vc-identitaet'), said = (entry && entry.export && entry.export.texteGetter) || {};
    if (entry && entry.export) for (const k of ['notIncluded', 'notIncludedFormer', 'notIncludedNoCode']) if (!named(said[k]) || !(entry.export.schluessel || [k]).includes(k)) missing.push(entry.format + '.' + k);
    if (text.includes("input: 'dueDates'") && !lines.some((z) => z && z.texte && named(z.texte.dueDate))) missing.push('texte.dueDate');
    const fields = Object.values(((angaben && angaben.zeilen.answer) || {}).fieldTexts || {});
    if (!fields.length || !fields.every(named)) missing.push('answer.fieldTexts');
    // An objection reads the wrong way round without the words for its yes and no.
    const objection = (((angaben && angaben.zeilen.answer) || {}).valueTexts || {})['advanceCare.spousalRepresentationObjection'] || {};
    for (const raw of ['ja', 'nein']) if (!named(objection[raw])) missing.push('answer.valueTexts.' + raw);
    if (missing.length) throw new Error(datei + ': die Angabe ' + [...new Set(missing)].join(', ') + ' (format-angaben) fehlt oder ist ungültig, nicht gebaut.');
  }
  // An extract as XML (`wurzel`): an element whose source is not described would be written as "not recorded" although the depot has the value.
  if (text.includes('function extractLines(') && /\bformatZuordnung\('format-angaben'\)/.test(text)) {
    for (const [id, line] of Object.entries((angaben && angaben.zeilen) || {}).filter(([, z]) => z && z.wurzel && Array.isArray(z.gruppen))) {
      const known = Object.entries(line.quellen || {}).filter(([, q]) => q && typeof q.typ === 'string').flatMap(([k, q]) => [k, q.pruefen]);
      const missing = line.gruppen.flatMap((g) => g.elemente).flatMap((e) => [e.quelle, e.pruefen]).filter((k) => k && !known.includes(k));
      if (missing.length) throw new Error(datei + ': die Angabe ' + id + '.quellen.' + missing.join(', ' + id + '.quellen.') + ' (format-angaben) fehlt oder ist ungültig, nicht gebaut.');
    }
  }
  // Die Arten gehaltener Nachweise: Fehlte eine, ginge ein Nachweis nur noch als Text ins Depot und der Riegel „nur Gesundheit“ griffe für ihn nicht.
  if (text.includes('const HELD_ORIGINALS') && /\bformatZuordnung\('format-angaben'\)/.test(text)) {
    const arten = Object.values((angaben && angaben.zeilen) || {}).filter((z) => z && z.arten !== undefined).flatMap((z) => (typeof z.sektor === 'string' && z.sektor ? z.arten : [null]));
    const ganz = (a) => a && ['typ', 'package', 'original', 'uebernahmeFormat'].every((k) => typeof a[k] === 'string' && a[k])
      && a.texte && ['label', 'fertig', 'hinweis', 'pruefstelle', 'uebernahmeHinweis'].every((k) => typeof a.texte[k] === 'string' && a.texte[k]);
    if (!Array.isArray(arten) || !arten.length || !arten.every(ganz) || new Set(arten.map((a) => a.package)).size !== arten.length) {
      throw new Error(datei + ': die Arten gehaltener Nachweise (format-angaben, arten) fehlen oder sind unvollständig, nicht gebaut.');
    }
  }
  if (text.includes('_BEREICH_ABLAUF.geruestPlaetze')) {
    const ablauf = module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'bereich-ablauf');
    const plaetze = ablauf && ablauf.eintraege && ablauf.eintraege.geruestPlaetze;
    const gut = Array.isArray(plaetze) && plaetze.length && plaetze.every((p) => p && typeof p.id === 'string' && p.id && (p.fachgruppe === true) !== (typeof p.satz === 'string' && p.satz !== ''))
      && new Set(plaetze.map((p) => p.id)).size === plaetze.length;
    if (!gut) throw new Error(datei + ': die Plätze der Bereichsseite (bereich-ablauf, geruestPlaetze) fehlen oder sind ungültig, nicht gebaut.');
  }
  // Every row of `format-angaben` that the text asks for by name must be there: without the row `answer` an answer would go out without its file and
  // without a word.
  const rows = (module.find((m) => m && m.modulTyp === 'formatZuordnung' && m.zuordnung === 'format-angaben') || {}).zeilen;
  const absent = rows ? [...new Set([...text.matchAll(/\bformatAngaben\('([a-z0-9-]+)'\)/g)].map((m) => m[1]))].filter((n) => !rows[n] || typeof rows[n] !== 'object') : [];
  if (absent.length) throw new Error(datei + ': format-angaben has no row for what the kernel asks for, not built: ' + absent.sort().join(', '));
  _sheetMandatoryCheck(text, module, datei, documents);
  _handSheetsCheck(text, module, datei);
  _questionSheetCheck(text, module, datei);
  _cardCheck(text, module, datei);
  _quickViewCheck(text, module, datei);
  _formatListsCheck(text, module, datei);
  _showcaseCheck(text, module, datei);
  _documentRemindersCheck(text, module, datei);
  if (hasFormatRegion) _quietOutputsCheck(text, module, datei);
}

/* Outputs that would be missing without a word (2026-12-23): the cover of a held original (`custody-cover`), what was declared (`third-party-declaration`), the
   view of a held document (`document-view`) and a held document with the person in it (every row with `personDocument`). At run time the core offers none of
   them when the row, a statement in it or the function it names is missing; a recipe like that is not built. A core that does not ask for a row checks nothing.
   Test: tests/format-lines-invented.test.js. */
function _quietOutputsCheck(text, module, datei) {
  const table = module.find((m) => m && m.modulTyp === 'formatZuordnung' && m.zuordnung === 'format-angaben');
  const rows = (table && table.zeilen) || {}, faults = [];
  const named = (v) => typeof v === 'string' && !!v.trim(), kind = (v) => named(v) && /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(v), there = (name) => text.includes("'" + name + "':");
  const need = (ok, what) => { if (!ok) faults.push(what); };
  const task = (id, row, field, name) => need(named(row[field]) && there(row[field] + '.' + name), id + '.' + field);
  if (text.includes("formatAngaben('custody-cover')")) {
    const row = rows['custody-cover'] || {};
    task('custody-cover', row, 'format', 'custody');
    need(kind(row.mime), 'custody-cover.mime');
  }
  if (text.includes("formatAngaben('third-party-declaration')")) {
    const row = rows['third-party-declaration'] || {};
    task('third-party-declaration', row, 'format', 'declaration');
    task('third-party-declaration', row, 'base', 'narrative');
    const lists = module.filter((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'terminologie-begriffe').flatMap((m) => (Array.isArray(m.eintraege) ? m.eintraege : []));
    need(named(row.terms) && lists.some((l) => l && l[row.terms] && kind(l[row.terms].mime)), 'third-party-declaration.terms');
  }
  // The withdrawal of a hand-over: without the format, the guide or the file type it could not be written, and an earlier one no longer be read.
  if (text.includes("formatAngaben('widerruf')") && text.includes("'withdrawal')(")) {
    const row = rows.widerruf || {}, names = row.kontext && typeof row.kontext === 'object' ? Object.values(row.kontext) : [];
    task('widerruf', row, 'format', 'withdrawal');
    task('widerruf', row, 'format', 'read');
    need(named(row.leitfaden), 'widerruf.leitfaden');
    need(names.length > 0 && names.every(named), 'widerruf.kontext');
    need(kind(row.mime) && /^\.[a-z0-9]+$/.test(row.ending || ''), 'widerruf.mime');
  }
  if (text.includes("formatAngaben('document-view').mimes")) {
    const mimes = (rows['document-view'] || {}).mimes;
    need(Array.isArray(mimes) && mimes.length > 0 && mimes.every(kind), 'document-view.mimes');
  }
  if (text.includes('function personDocumentType(') && /\bformatZuordnung\('format-angaben'\)/.test(text)) {
    const own = Object.entries(rows).filter(([, r]) => r && r.personDocument !== undefined);
    for (const [id, row] of own) {
      need(named(row.personDocument) && there(row.personDocument), id + '.personDocument');
      task(id, row, 'base', 'narrative');
      need(named(row.package), id + '.package');
    }
    // A writer in a format file that no row names would never be offered.
    for (const [, name] of text.matchAll(/'([a-z0-9-]+\.person-document)':/g)) need(own.some(([, r]) => r.personDocument === name), name + ' without a row');
  }
  // The details of the person that hold a way shut: the checked identifier and the last name, each with its reason (the kernel asks the same of the row).
  if (text.includes('function _personDetailsListed(')) {
    for (const [id, row] of Object.entries(rows)) for (const part of ['documents', 'bundle']) {
      const person = row && row[part] && row[part].person;
      if (row && row[part] === undefined) continue;
      const details = person && typeof person === 'object' && !Array.isArray(person) ? Object.values(person) : [], reads = (d) => !!d && Array.isArray(d.fields) && d.fields.includes('last');
      need(details.some((d) => d && d.identifier === true && named(d.reason)), id + '.' + part + '.person identifier');
      for (const d of details) need(!!d && ['identifier', 'name'].every((k) => !(k in d) || d[k] === true) && (!reads(d) || named(d.reason)) && (d.name !== true || details.some(reads)), id + '.' + part + '.person');
    }
  }
  if (faults.length) throw new Error(datei + ': rows of format-angaben for an output are missing or incomplete, the output would be missing without a word, not built: ' + [...new Set(faults)].sort().join(', '));
}

/* Flowing PDF sheets: the core names per sheet what must appear (SHEET_MANDATORY), the module `sheet-<id>` says where. A recipe whose
   module leaves one out is not built. At runtime the core adds what is missing; that is for a module that did not come through here.
   A document module of the recipe that brings a sheet of its own (`dokAusgabe.sheet`) is held to the same list. */
const SHEET_MANDATORY_LITERAL = /\nconst SHEET_MANDATORY = _tiefEingefroren\((\{[\s\S]*?\n\})\);\n/;
function _sheetMandatoryCheck(text, module, datei, documents = []) {
  if (/\bcardSheetModel\b/.test(text)) _cardSheetCheck(text, module, datei);
  if (!text.includes('const SHEET_MANDATORY = ')) return;
  let mandatory = null;
  try { mandatory = JSON.parse(SHEET_MANDATORY_LITERAL.exec(text)[1]); } catch (_) { throw new Error(datei + ': die Pflichtangaben der PDF-Blätter (SHEET_MANDATORY) sind nicht lesbar, nicht gebaut.'); }
  const missing = [], faults = [];
  // Documents come as modules of their own or in the list of the instruments of provision (`vorsorge-dokumente`).
  const listed = (module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'vorsorge-dokumente') || {}).eintraege;
  const own = documents.concat(Array.isArray(listed) ? listed : []).filter((m) => m && m.dokAusgabe && m.dokAusgabe.sheet !== undefined).map((m) => ({ id: 'document', name: String(m.id) + ', dokAusgabe.sheet', sheet: m.dokAusgabe.sheet }));
  for (const { id, name, sheet } of Object.keys(mandatory).map((k) => ({ id: k, name: 'sheet-' + k, sheet: (module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'sheet-' + k) || {}).eintraege })).concat(mandatory.document ? own : [])) {
    const blocks = sheet && Array.isArray(sheet.blocks) ? sheet.blocks : [];
    // The drawing passes over what is no block and over a footer part it does not know or has already: the build names both, so nothing goes silently.
    const shape = (list, where) => list.forEach((b, i) => {
      if (!b || typeof b !== 'object' || Array.isArray(b)) faults.push(where + '[' + i + '] is no block');
      else if (Array.isArray(b.blocks)) shape(b.blocks, where + '[' + i + '].blocks');
    });
    shape(blocks, name + ': blocks');
    const known = ((mandatory[id].parts || {}).footer || []).concat(mandatory[id].footerAlso || []), seen = new Set();
    for (const n of blocks.filter((b) => b && b.block === 'footer').flatMap((b) => (b.parts === undefined ? [] : b.parts))) {
      if (!known.includes(n)) faults.push(name + ': footer.parts ' + JSON.stringify(n) + ' is unknown'); else if (seen.has(n)) faults.push(name + ': footer.parts ' + n + ' is there twice');
      seen.add(n);
    }
    // The appendix has a signature line of its own; in front of other content it would read as the signature of the document.
    const last = mandatory[id].last ? blocks.findIndex((b) => b && b.block === 'each' && b.part === mandatory[id].last) : -1;
    if (last >= 0) for (const b of blocks.slice(last + 1)) if (b && b.block !== 'footer') faults.push(name + ': ' + b.block + ' stands after each.' + mandatory[id].last);
    const check = (list, parts, where) => {
      for (const kind of Object.keys(parts)) {
        const named = list.filter((b) => b && b.block === kind).flatMap((b) => Object.keys(b).filter((k) => k !== 'block').flatMap((k) => b[k]));
        for (const n of parts[kind]) if (!named.includes(n)) missing.push(where + kind + '.' + n);
      }
    };
    const before = missing.length;
    check(blocks, mandatory[id].parts, name + ': ');
    const group = blocks.findIndex((b) => b && b.block === 'each');
    if (mandatory[id].first && group >= 0 && missing.length === before) check(blocks.slice(0, group), mandatory[id].first, name + ': before the first group ');
    // The blocks inside each group: one left out would hand its rows to the end of the sheet, away from their group.
    const groups = (list) => list.filter((b) => b && b.block === 'each').flatMap((b) => [b, ...groups(Array.isArray(b.blocks) ? b.blocks : [])]);
    for (const [part, parts] of Object.entries(mandatory[id].inner || {})) {
      const found = groups(blocks).filter((b) => b.part === part);
      if (!found.length) missing.push(name + ': each.' + part);
      for (const b of found) check(Array.isArray(b.blocks) ? b.blocks : [], parts, name + ': ' + part + ' > ');
    }
  }
  if (missing.length) throw new Error(datei + ': der Beschreibung eines PDF-Blatts fehlen Pflichtangaben, nicht gebaut: ' + [...new Set(missing)].join(', '));
  if (faults.length) throw new Error(datei + ': die Beschreibung eines PDF-Blatts ist fehlerhaft, nicht gebaut: ' + [...new Set(faults)].join(', '));
}
/* The sheet of the card (module `card`, `sheet`). The core names the forms, the smallest type, the uses of type and colour and the parts of the footer; the module fills all of them:
   each form exactly once, every field that stands in the head of the card under a role some part takes, no type below the floor, the whole footer. Nothing is
   ever added to the sheet, so its description must place every part exactly once, in a surface that takes its form (the rule of _surfaceBlocks). */
function _cardSheetOf(module) { const card = module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'card'); return (card && card.eintraege && card.eintraege.sheet) || null; }
function _cardSheetCheck(text, module, datei) {
  const literal = (name) => { try { return JSON.parse(new RegExp('\\nconst ' + name + ' = _tiefEingefroren\\(([\\s\\S]*?)\\);\\n').exec(text)[1]); } catch (_) { throw new Error(datei + ': ' + name + ' (Blatt der Karte) ist nicht lesbar, nicht gebaut.'); } };
  const { top, flow } = literal('SHEET_SURFACES'), floor = literal('SURFACE_MIN_PT'), footer = literal('SURFACE_FOOTER'), style = literal('SURFACE_STYLE'), order = Object.keys(top), faults = [];
  const card = (module.find((m) => m && m.modulTyp === 'inhalt' && m.inhalt === 'card') || {}).eintraege || {}, spec = card.sheet || {}, parts = spec.parts || {};
  const named = (v) => typeof v === 'string' && v !== '', forms = [top, flow].flatMap((s) => Object.values(s).flat());
  if (!named(spec.page)) faults.push('page');
  if (text.includes('_CARD_SHEET.format') && !Object.hasOwn(PDF_PAGE_FORMATS, String(spec.format))) faults.push('format');
  for (const f of forms) if (Object.values(parts).filter((p) => p && p.form === f).length !== 1) faults.push('parts: ' + f + ' not exactly once');
  const roles = new Set();
  for (const [n, p] of Object.entries(parts)) {
    if (!p || !forms.includes(p.form)) faults.push('parts.' + n + '.form');
    else if (['heading', 'caption'].includes(p.form)) { if (!named((card.texts || {})[p.text])) faults.push('parts.' + n + '.text'); }
    else if (!['image', 'rows'].includes(p.form)) { if (Array.isArray(p.roles) && p.roles.length && p.roles.every(named)) p.roles.forEach((x) => roles.add(x)); else faults.push('parts.' + n + '.roles'); }
  }
  const region = /\nconst AB_WERK_CARD = (\[.*\]);\n/.exec(text), fields = region ? (JSON.parse(region[1]).find((m) => m && m.inhalt === 'card-fields') || {}).eintraege : null;
  if (Array.isArray(fields)) {
    for (const e of fields) if (e.gruppe === 'kopf' && !roles.has(e.rolle)) faults.push('parts: no part takes ' + e.feld);
    for (const x of roles) if (!fields.some((e) => e.rolle === x)) faults.push('parts: no field has the role ' + x);
  }
  for (const k of Object.keys(style)) {
    for (const use of style[k]) if (!named((spec[k] || {})[use])) faults.push(k + '.' + use);
    for (const use of Object.keys(spec[k] || {})) if (!style[k].includes(use)) faults.push(k + '.' + use + ' is unknown');
  }
  for (const k of Object.keys(floor)) if (!(typeof (spec.minPt || {})[k] === 'number' && spec.minPt[k] >= floor[k])) faults.push('minPt.' + k);
  if (!Array.isArray(spec.footer) || spec.footer.length !== footer.length || spec.footer[0] !== footer[0] || !footer.every((n) => spec.footer.includes(n))) faults.push('footer');
  if (faults.length) throw new Error(datei + ': dem Blatt der Karte (card, sheet) fehlen Angaben, nicht gebaut: ' + [...new Set(faults)].join(', '));
  const name = 'sheet-' + spec.description, found = module.filter((m) => m && m.modulTyp === 'inhalt' && m.inhalt === name);
  if (found.length !== 1) throw new Error(datei + ': die Beschreibung der Notfallkarte (' + name + ') kommt ' + found.length + '-mal im Rezept vor, nicht gebaut.');
  const sheet = found[0].eintraege, blocks = sheet && Array.isArray(sheet.blocks) ? sheet.blocks : [], used = [];
  const good = Object.keys(sheet || {}).length === 1 && blocks.length >= order.length && blocks.every((b, i) => {
    const surfaces = i < order.length ? top : flow, takes = b && Object.hasOwn(surfaces, b.block) ? surfaces[b.block] : null;
    return takes && (i >= order.length || order[i] === b.block) && Object.keys(b).length === takes.length + 1
      && takes.every((form) => typeof b[form] === 'string' && Object.hasOwn(parts, b[form]) && parts[b[form]].form === form && used.push(b[form]));
  });
  const open = Object.keys(parts).filter((n) => used.filter((u) => u === n).length !== 1);
  if (!good || open.length) throw new Error(datei + ': die Beschreibung der Notfallkarte (' + name + ') ist fehlerhaft' + (open.length ? ', nicht genau einmal an passender Stelle: ' + open.join(', ') : '') + ', nicht gebaut.');
}

/* Sheets to fill in by hand (2026-12-23): the core asks at fixed places which sheet to offer (handSheetAt, offerHandSheet, _handSheetButtonWire).
   The module `hand-sheets` answers every one of them; `null` says "no sheet here" on purpose. A place it does not mention, a place that names
   an unknown sheet and a sheet without title, note, lines or texts stop the build: at runtime the offer would silently be gone. */
function _handSheetsCheck(text, module, datei) {
  if (!text.includes("inhaltAusModul('hand-sheets'")) return;
  const m = module.find((x) => x && x.modulTyp === 'inhalt' && x.inhalt === 'hand-sheets');
  const { sheets, places } = (m && m.eintraege) || {};
  const named = (v) => typeof v === 'string' && v !== '';
  const faults = [];
  for (const [id, s] of Object.entries(sheets || {})) {
    const ok = s && [s.title, s.note, s.screenHint, s.print].every(named) && Array.isArray(s.lines) && s.lines.length && Array.isArray(s.sections)
      && s.lines.every((l) => l && named(l.label) && (l.example === undefined || named(l.example))) && s.sections.every((a) => a && named(a.title) && named(a.text));
    if (!ok) faults.push('sheets.' + id);
  }
  const asked = [...text.matchAll(/\b(handSheetAt|offerHandSheet)\('([a-z-]+)'\)|\b_handSheetButtonWire\('[a-z-]+', '([a-z-]+)'\)/g)];
  for (const [, reader, a, b] of asked) {
    const place = a || b, p = Object.prototype.hasOwnProperty.call(places || {}, place) ? places[place] : undefined;
    if (p === null) continue;
    const ok = p && named(p.button) && Object.prototype.hasOwnProperty.call(sheets || {}, p.sheet) && (reader !== 'offerHandSheet' || [p.title, p.text, p.later].every(named));
    if (!ok) faults.push('places.' + place);
  }
  if (faults.length) throw new Error(datei + ': den Blättern zum Ausfüllen von Hand (hand-sheets) fehlen Angaben, nicht gebaut: ' + [...new Set(faults)].sort().join(', '));
}

/* Questions on entries (2026-12-23): the module `question-sheet` names the target fields, the way, the name of the file and every text the core asks
   for (_questionSheetText); the row `question-sheet` of format-angaben carries both templates, the MIME type and what an own sheet looks like. With a gap
   the button at a field, a line of the sheet or the file in the standard would silently be missing, so there is no build. */
function _questionSheetCheck(text, module, datei) {
  if (!text.includes("inhaltAusModul('question-sheet'")) return;
  const m = module.find((x) => x && x.modulTyp === 'inhalt' && x.inhalt === 'question-sheet');
  const table = module.find((x) => x && x.modulTyp === 'formatZuordnung' && x.zuordnung === 'format-angaben');
  const e = (m && m.eintraege) || {}, f = (table && table.zeilen && table.zeilen['question-sheet']) || {}, own = f.own || {};
  const named = (v) => typeof v === 'string' && v !== '';
  const fields = (l) => Array.isArray(l) && l.length > 0 && l.every((z) => typeof z === 'string' && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(z));
  const faults = [];
  if (!fields(e.targets)) faults.push('targets');
  for (const [kind, l] of Object.entries(e.fieldsByRecipient || {})) if (!fields(l)) faults.push('fieldsByRecipient.' + kind);
  for (const k of ['way', 'fileName']) if (!named(e[k])) faults.push(k);
  for (const [, k] of text.matchAll(/_questionSheetText\('([A-Za-z]+)'\)/g)) if (!named((e.texts || {})[k])) faults.push('texts.' + k);
  // A core that does not ask for the row of the format (before this change) is built as before.
  const asked = text.includes("formatAngaben('question-sheet')");
  if (asked) for (const k of ['sheet', 'filled']) if (!f[k] || typeof f[k] !== 'object') faults.push('format-angaben.question-sheet.' + k);
  if (asked && !named(f.mime)) faults.push('format-angaben.question-sheet.mime');
  if (asked && !([own.typeKey, own.questions, own.questionPrefix].every(named) && [own.types, own.groups].every((l) => Array.isArray(l) && l.length && l.every(named)))) faults.push('format-angaben.question-sheet.own');
  if (faults.length) throw new Error(datei + ': dem Blatt für ein Gespräch (question-sheet) fehlen Angaben, nicht gebaut: ' + [...new Set(faults)].sort().join(', '));
}

/* The card (2026-12-23): the module `card` names what the core asks for. `store` is the key under which depots already in people's hands keep the
   choice of the person. Any other key would leave that choice unread and put switched-off details on the card, so nothing else is built.
   Test: tests/card-module.test.js. */
const CARD_STORE_SAVED = 'notfallKarte';
function _cardCheck(text, module, datei) {
  if (!text.includes("inhaltAusModul('card'")) return;
  const all = module.filter((x) => x && x.modulTyp === 'inhalt' && x.inhalt === 'card');
  const e = (all[0] && all[0].eintraege) || {};
  const named = (v) => typeof v === 'string' && v !== '';
  const faults = [];
  if (all.length !== 1) faults.push(all.length ? 'mehrfach' : 'Modul');
  if (e.store !== CARD_STORE_SAVED) faults.push('store');
  if (!named(e.role)) faults.push('role');
  if (text.includes('_CARD.recordId') && !named(e.recordId)) faults.push('recordId');
  for (const [, k] of text.matchAll(/_cardText\('([A-Za-z]+)'\)/g)) if (!named((e.texts || {})[k])) faults.push('texts.' + k);
  for (const [, k] of text.matchAll(/_cardWay\('([A-Za-z]+)'\)/g)) {
    const w = (e.ways || {})[k] || {};
    for (const part of k === 'qr' ? ['function'] : ['function', 'mime', 'extension']) if (!named(w[part])) faults.push('ways.' + k + '.' + part);
  }
  for (const [, k] of text.matchAll(/_cardFileName\('([A-Za-z]+)'\)/g)) if (!named((e.files || {})[k])) faults.push('files.' + k);
  if (faults.length) throw new Error(datei + ': der Karte (card) fehlen Angaben, nicht gebaut: ' + [...new Set(faults)].sort().join(', '));
}

/* The view to read quickly (2026-12-23), module `quick-view`: mode, texts, groups. A mode of the core may not be taken, the people to call come first,
   and a group for the rest is there, so that every row has its place. Test: tests/quick-view-module.test.js. */
function _quickViewCheck(text, module, datei) {
  if (!text.includes("inhaltAusModul('quick-view'")) return;
  const all = module.filter((x) => x && x.modulTyp === 'inhalt' && x.inhalt === 'quick-view');
  const e = (all[0] && all[0].eintraege) || {}, faults = [];
  const named = (v) => typeof v === 'string' && v !== '';
  const list = (l) => Array.isArray(l) && l.length > 0;
  if (all.length !== 1) faults.push(all.length ? 'mehrfach' : 'Modul');
  if (!named(e.mode) || e.mode === 'anker' || module.some((x) => x && x.modulTyp === 'inhalt' && x.inhalt === 'acting-person' && x.eintraege && x.eintraege.mode === e.mode)) faults.push('mode');
  for (const k of ['colour', 'station', 'operationsRole']) if (!named(e[k])) faults.push(k);
  for (const k of ['head', 'changeAt', 'omit', 'cardGroups']) if (!list(e[k]) || !e[k].every(named)) faults.push(k);
  const groups = list(e.groups) ? e.groups : [];
  if (!groups.length || groups[0].kind !== 'calls') faults.push('groups.calls');
  if (groups.filter((g) => g.kind === 'rest').length !== 1) faults.push('groups.rest');
  for (const g of groups) if (!named(g.key) || !named(g.title) || !(g.kind === 'calls' || g.kind === 'rest' || named(g.areaOf))) faults.push('groups.' + (g.key || '?'));
  for (const [, k] of text.matchAll(/_quickText\('([A-Za-z]+)'\)/g)) if (!named((e.texts || {})[k])) faults.push('texts.' + k);
  if (faults.length) throw new Error(datei + ': der Lesesicht (quick-view) fehlen Angaben, nicht gebaut: ' + [...new Set(faults)].sort().join(', '));
}

/* The lists of persons that a format may take from a depot (2026-12-23, U2-ADR-146): exactly those that go out in it today. The row of the format in
   format-angaben names them (`lists`: area, field, required details). A list more, another field or a required detail less stops the build, so that no
   module widens what leaves the depot; a list missing stops it too, because the emergency contacts would silently vanish from the QR code. */
const FORMAT_PERSON_LISTS = Object.freeze({ vcard: Object.freeze({ emergency: 'health.emergencyContacts:tel' }) });
function _formatListsCheck(text, module, datei) {
  if (!text.includes('function _releasedLists(')) return;
  const table = module.find((x) => x && x.modulTyp === 'formatZuordnung' && x.zuordnung === 'format-angaben');
  if (!table) return;
  const rows = table.zeilen || {}, faults = [];
  const form = (l) => (l && typeof l === 'object' && Array.isArray(l.needs) && Object.keys(l).sort().join() === 'feld,needs,sektor' ? l.sektor + '.' + l.feld + ':' + l.needs.join() : '');
  for (const format of new Set(Object.keys(rows).concat(Object.keys(FORMAT_PERSON_LISTS)))) {
    const lists = (rows[format] || {}).lists || {}, allowed = FORMAT_PERSON_LISTS[format] || {};
    for (const key of new Set(Object.keys(lists).concat(Object.keys(allowed)))) if (!allowed[key] || form(lists[key]) !== allowed[key]) faults.push(format + '.lists.' + key);
  }
  // Without a row for the name or a required detail a contact would lose it on the way out.
  for (const [format, allowed] of Object.entries(FORMAT_PERSON_LISTS)) for (const rule of Object.values(allowed)) {
    const contacts = (rows[format] || {}).contacts;
    for (const k of ['name'].concat(rule.split(':')[1].split(','))) if (!(Array.isArray(contacts) && contacts.some((z) => z && z.feld === k && z.ziel))) faults.push(format + '.contacts.' + k);
  }
  // The card names the field of the emergency contacts by its role; the format must take the same one.
  const card = module.find((x) => x && x.modulTyp === 'inhalt' && x.inhalt === 'card-fields');
  const row = card && Array.isArray(card.eintraege) ? card.eintraege.find((e) => e && e.rolle === 'call') : null;
  if (row && !Object.values(FORMAT_PERSON_LISTS.vcard).includes(row.sektor + '.' + row.feld + ':tel')) faults.push('card-fields.call');
  if (faults.length) throw new Error(datei + ': Personenlisten für ein Format (format-angaben, lists) sind nicht erlaubt oder fehlen, nicht gebaut: ' + faults.sort().join(', '));
}

/* What a demo shows of a format (2026-12-23, U2-ADR-146): the entry `showcase` of format-angaben. A gap would show a window without content, and a name of the
   kernel's own stations or outputs would never be reached, so there is no build. */
function _showcaseCheck(text, module, datei) {
  if (!text.includes("formatAngaben('showcase')")) return;
  const table = module.find((x) => x && x.modulTyp === 'formatZuordnung' && x.zuordnung === 'format-angaben');
  if (!table) return;
  const shown = (table.zeilen || {}).showcase || {}, faults = [];
  const named = (v) => typeof v === 'string' && v !== '', names = (l) => Array.isArray(l) && l.length > 0 && l.every(named);
  const show = text.slice(text.indexOf('function _vorfuehrungAnsichtZeigen('));
  const own = new Set([...show.slice(0, show.indexOf('\n}\n')).matchAll(/\n    case '([a-z-]+)':/g)].map((m) => m[1]));
  const views = shown.views && typeof shown.views === 'object' ? shown.views : {}, links = shown.links && typeof shown.links === 'object' ? shown.links : {};
  if (!shown.views) faults.push('views');
  if (!shown.links) faults.push('links');
  for (const [k, v] of Object.entries(views)) if (own.has(k) || !v || !named(v.format) || !named(v.name) || !names(v.excerpt)) faults.push('views.' + k);
  for (const [k, format] of Object.entries(links)) if (!k.startsWith('ausgabe:') || k === 'ausgabe:anfrage-antwort' || !named(format)) faults.push('links.' + k);
  if (!names(shown.readable)) faults.push('readable');
  if (faults.length) throw new Error(datei + ': der Vorführung (format-angaben, showcase) fehlen Angaben, nicht gebaut: ' + faults.sort().join(', '));
}

/* Reminders to check a document (2026-12-23): the module `document-reminders` names the intervals of both places. Without a place, a number of months
   or a text the choice would silently shrink, so there is no build. */
function _documentRemindersCheck(text, module, datei) {
  if (!text.includes("inhaltAusModul('document-reminders'")) return;
  const m = module.find((x) => x && x.modulTyp === 'inhalt' && x.inhalt === 'document-reminders'), e = (m && m.eintraege) || {};
  const good = (c) => c && Number.isInteger(c.months) && c.months >= 0 && typeof c.text === 'string' && c.text !== '';
  const faults = ['chips', 'list'].filter((k) => !(Array.isArray(e[k]) && e[k].length && e[k].every(good) && new Set(e[k].map((c) => c.months)).size === e[k].length));
  if (faults.length) throw new Error(datei + ': den Erinnerungen an ein Dokument (document-reminders) fehlen Angaben, nicht gebaut: ' + faults.join(', '));
}

/* Die Ansage nach dem Speichern liest zwei Texte mit Platzhaltern, für die der Kern keinen Ersatz trägt. Ohne Sprachmodul (Testbau) wird nichts verlangt. */
const ANSAGE_TEXTE = Object.freeze({ feldAutosaveAnsageFeld: ['{feld}'], feldAutosaveAnsageMehrere: ['{n}', '{liste}'] });
function _ansageTextePruefen(text, roheModule, datei) {
  const sprachmodule = roheModule.filter((m) => m && m.modulTyp === 'textsatz' && m.texte);
  if (!sprachmodule.length) return;
  for (const [schluessel, plaetze] of Object.entries(ANSAGE_TEXTE)) {
    if (!text.includes('STRINGS.' + schluessel + '.replace(') && !text.includes('STRINGS.' + schluessel + '\n')) continue;
    const saetze = sprachmodule.map((m) => m.texte['strings:' + schluessel + '.text']).filter((s) => s !== undefined);
    if (!saetze.length || !saetze.every((s) => typeof s === 'string' && plaetze.every((p) => s.includes(p)))) {
      throw new Error(datei + ': dem Sprachmodul fehlt der Text strings:' + schluessel + '.text mit ' + plaetze.join(', ') + ', nicht gebaut.');
    }
  }
}

/* The expiry of a representation (module representation-rules, 23.12.2026). A misspelt field, ground, text or path would show an expired
   representation without saying so. Every name is therefore looked up where it is defined: fields in the area catalogue, grounds in the labels,
   texts in the language modules, the period in the legal area. A legal area that states no period (null) is an answer, not a gap. A kind of
   module that the recipe does not bring at all (test builds) is not asked. */
function _expiryRulePruefen(text, roheModule, datei) {
  if (!text.includes('REPRESENTATION_RULES.expiry')) return;
  const von = (typ) => roheModule.filter((m) => m && m.modulTyp === typ);
  const inhalt = (kennung) => Object.assign({}, ...von('inhalt').filter((m) => m.inhalt === kennung).map((m) => m.eintraege || {}));
  const eigen = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  const wort = (w) => typeof w === 'string' && w !== '';
  if (!von('inhalt').some((m) => m.inhalt === 'representation-rules')) return;
  const regeln = inhalt('representation-rules');
  const regel = regeln.expiry;
  const offen = [];
  const felder = JSON.stringify(von('bereicheNativ'));
  const sprachen = von('textsatz').filter((m) => m.texte);
  const rechtsraeume = von('rechtsraum').filter((m) => m.typen);
  // A ground can belong to the law of some jurisdictions only (`jurisdictions`). Then only their modules have to name its instrument, and any recipe whose
  // documents or situations use it; elsewhere the note on its end is missing (24.12.2026). Without `jurisdictions` one module has to name it, as before.
  const genutzt = JSON.stringify(roheModule.filter((m) => m && ['dokumentModul', 'dokumente', 'standardVorlage', 'logikModul', 'angehoerigenVorlage', 'situation'].includes(m.modulTyp)));
  const namen = inhalt('vorsorge-texte');
  for (const k of ['field', 'sinceField']) {
    if (!regel || !wort(regel[k]) || (von('bereicheNativ').length && !felder.includes('"id":' + JSON.stringify(regel[k])))) offen.push(k);
  }
  const uebersicht = (Array.isArray(regeln.overview) ? regeln.overview : []).find((o) => o && regel && o.field === regel.field);
  if (!uebersicht) offen.push('field ohne Übersicht');
  const gruende = Object.entries((regel && regel.grounds) || {});
  if (!gruende.length) offen.push('grounds');
  for (const [grund, g] of gruende) {
    if (uebersicht && !eigen(namen[uebersicht.labels], grund)) offen.push(grund);
    for (const k of ['running', 'expired', 'note']) {
      const satz = g && g[k] && g[k].satz;
      if (!wort(satz) || (sprachen.length && !sprachen.some((m) => wort(m.texte['strings:' + satz + '.text'])))) offen.push(grund + '.' + k);
    }
    const kataloge = rechtsraeume.map((m) => m.typen), eigene = g && Array.isArray(g.jurisdictions) && g.jurisdictions.length ? g.jurisdictions : null;
    const nennt = g && kataloge.some((t) => eigen(t, g.instrument));
    if (!g || !wort(g.instrument)) offen.push(grund + '.instrument');
    else if (eigene) {
      if (rechtsraeume.some((m) => eigene.includes(m.rechtsraum) && !eigen(m.typen, g.instrument)) || (kataloge.length && !nennt && genutzt.includes(JSON.stringify(g.instrument)))) offen.push(grund + '.instrument');
    } else if (kataloge.length && !nennt) offen.push(grund + '.instrument');
    const pfad = g && g.months;
    if (!Array.isArray(pfad) || !pfad.length || !pfad.every(wort)) { offen.push(grund + '.months'); continue; }
    for (const t of kataloge.filter((k) => eigen(k, g.instrument))) {
      const eintrag = t[g.instrument];
      if (eigen(eintrag, pfad[0]) && eintrag[pfad[0]] === null) continue;
      if (typeof pfad.reduce((o, k) => (o == null ? undefined : o[k]), eintrag) !== 'number') { offen.push(grund + '.months'); break; }
    }
  }
  if (offen.length) throw new Error(datei + ': der Ablauf einer Vertretung ist nicht vollständig angegeben (representation-rules, expiry): ' + offen.join(', ') + ', nicht gebaut.');
}

/* DER GRUNDSTIL (23.12.2026): der Text der Stilelemente „design-system“ und „schutz-stil“ kommt aus dem Modul des Typs „grundstil“. Der Kern
   trägt beide Elemente leer. Der Schutz-Stil hält Notfall, Warnungen, Sicherungsanzeige und Fokus gegen das Erscheinungsbild; darum baut kein
   Produkt ohne ihn und keines, dem eine der Pflichtregeln fehlt (GRUNDSTIL_PFLICHT). Ein Kern mit gefüllten Stilelementen (ein Stand davor)
   bleibt unberührt. */
const GRUNDSTIL_ELEMENTE = Object.freeze({ designSystem: '\n<style id="design-system">\n', schutz: '\n<style id="schutz-stil">\n' });
const GRUNDSTIL_PFLICHT = Object.freeze([
  /(^|\})\s*:focus-visible\s*\{[^}]*outline:[^;}]*!important/, /\[hidden\]:not\(\[hidden="until-found"\]\)\s*\{\s*display:\s*none\s*!important/,
  /\.modal-warnung\s*\{[^}]*!important/, /\.quick-frame\s*\{[^}]*!important/, /\.tb-save-status\.ist-fehlgeschlagen\s*\{[^}]*!important/,
  /\.sr-only\s*\{[^}]*!important/, /\.sprunglink\s*\{[^}]*!important/, /\.herkunft-zeichen\s*\{[^}]*!important/,
  /html\.fs-medium\s*\{[^}]*!important/, /html\.fs-large\s*\{[^}]*!important/, /\[data-schutz\]:not\(\[hidden\]\)/,
  /#eingang-fehler-hinweis\s*\{[^}]*position:\s*fixed\s*!important/, /#vd-gesicherte-kopie\s*\{[^}]*max-width:/,
]);
function _grundstilFunde(modul) {
  const funde = [];
  for (const k of Object.keys(modul)) if (!['modulTyp', 'id', 'designSystem', 'schutz'].includes(k)) funde.push('unbekannter Schlüssel ' + k);
  for (const k of ['designSystem', 'schutz']) {
    if (typeof modul[k] !== 'string' || !modul[k].trim() || !modul[k].endsWith('\n')) funde.push(k + ' fehlt oder ist leer');
    else if (/<\/?(style|script)|<!--/i.test(modul[k])) funde.push(k + ' trägt HTML');
  }
  if (typeof modul.schutz === 'string') {
    const css = modul.schutz.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of GRUNDSTIL_PFLICHT) if (!m.test(css)) funde.push('schutz ohne Pflichtregel ' + m.source);
  }
  return funde;
}
function _grundstilAufText(quelle, roheModule, datei) {
  const module = (roheModule || []).filter((m) => m && m.modulTyp === 'grundstil');
  const leer = Object.values(GRUNDSTIL_ELEMENTE).filter((marke) => quelle.includes(marke + '</style>'));
  if (!leer.length) return quelle;
  if (leer.length !== 2) throw new Error(datei + ': nur eines der Stilelemente design-system und schutz-stil ist leer, nicht gebaut.');
  if (module.length !== 1) throw new Error(datei + ': das Rezept trägt ' + module.length + ' Grundstil-Module, erwartet genau eines. Ohne Schutz-Stil wird kein Produkt gebaut.');
  const funde = _grundstilFunde(module[0]);
  if (funde.length) throw new Error('Grundstil-Modul verletzt die Regeln, nicht gebaut:\n  ' + funde.join('\n  '));
  for (const teil of Object.keys(GRUNDSTIL_ELEMENTE)) {
    const marke = GRUNDSTIL_ELEMENTE[teil];
    const i = quelle.indexOf(marke) + marke.length;
    quelle = quelle.slice(0, i) + module[0][teil] + quelle.slice(i);
  }
  return quelle;
}

/* Fremdbibliotheken liegen neben dem Kern, im Kern steht je Bibliothek nur ein Platz mit Prüfsumme. Der Aufrufer setzt sie VORHER ein
   (tools/lib/bibliotheken-einsetzen.js), weil dieser Abschnitt keine Datei liest. Ein Text mit offenem Platz ergäbe eine Anwendung ohne
   PDF und QR-Code; daraus wird hier nichts gebaut. */
function _bibliothekenPflicht(text, datei) {
  const offen = [...text.matchAll(/\/\* VD-BIBLIOTHEK ([^ ]*)/g)].map((m) => m[1]);
  if (offen.length) throw new Error(datei + ': die Fremdbibliotheken sind nicht eingesetzt (' + offen.join(', ') + ') — erst tools/lib/bibliotheken-einsetzen.js, dann bauen.');
  // Derselbe Schritt setzt den Lizenz- und Urheberhinweis der Vorlagen und die Bildmarke ein: ohne sie geht nichts hinaus.
  if (/\nconst VORLAGEN_HINWEIS = Object\.freeze\(\{\}\);\n/.test(text)) throw new Error(datei + ': der Hinweis zu Lizenz und Urheberschaft der Vorlagen ist nicht eingesetzt (Region VORLAGEN-HINWEIS leer) — erst tools/lib/bibliotheken-einsetzen.js, dann bauen.');
  if (/\nconst LIZENZ_WORTLAUT = Object\.freeze\(\{\}\);\n/.test(text)) throw new Error(datei + ': die Quellenangaben der Lizenzgeber sind nicht eingesetzt (Region LIZENZ-WORTLAUT leer) — erst tools/lib/bibliotheken-einsetzen.js, dann bauen.');
  if (/\nconst HERKUNFTSORT_ANGABEN = null;\n/.test(text)) throw new Error(datei + ': die Angabe der Urheberin ist nicht eingesetzt (Region HERKUNFTSORT-ANGABEN leer) — erst tools/lib/bibliotheken-einsetzen.js, dann bauen.');
  if (/\/\* FORMAT-CODE:BEGIN[^\n]*\nconst FORMAT_CODE_FILES = Object\.freeze\(\{\}\);\n/.test(text)) throw new Error(datei + ': the code of the formats is not inserted (region FORMAT-CODE is empty), run tools/lib/bibliotheken-einsetzen.js first.');
  if (text.includes('<!-- VD-BILDMARKE -->')) throw new Error(datei + ': die Bildmarke ist nicht eingesetzt — erst tools/lib/bibliotheken-einsetzen.js, dann bauen.');
}
function produktTextErzeugen(kernText, { modulauswahl, vorDepotKonfigurationInhaltFn, unsignierteModule, serviceWorkerVorhanden, mitEntwicklerleiste, mitTestflaeche, zutatenliste }) {
  const datei = 'vivodepot.html';
  _bibliothekenPflicht(kernText, datei);
  kernText = mitEntwicklerleiste === true ? kernText : _entwicklerleisteSchneiden(kernText, datei);
  kernText = mitTestflaeche === true ? kernText : _kernTestflaecheSchneiden(kernText, datei);
  // Spezifikation 34.7 (md5 aa468bfa): BEIM ERZEUGEN abweisen. Ein Rezept, dessen Sprachmodul einen Herkunftsort-Schlüssel ohne die Angabe der Urheberin setzt, bringt
  // kein Produkt hervor: der Mangel ist hier sichtbar, wo er behoben werden kann. Die Schlüsselmenge liest der Konfektionierer aus DEMSELBEN Kern-Text (Block
  // HERKUNFTSORT_ANGABEN), aus dem er baut — dieselbe Quelle wie Kern und tools/herkunftsort-pruefen.js. Die Ergänzung beim Anzeigen ist nicht die einzige Prüfung.
  const angabenFehler = herkunftsortRezeptPruefen(kernText, (unsignierteModule || []).map((m) => m.roh));
  if (angabenFehler.length) throw new Error('Das Rezept trägt die Angabe der Urheberin nicht (Spezifikation 34.7):\n  ' + angabenFehler.join('\n  '));
  const nachVorDepot = _vorDepotNachladenSchneiden(_vorDepotKonfigurationAufText(kernText, modulauswahl, vorDepotKonfigurationInhaltFn, datei), datei);
  const nachServiceWorker = _serviceWorkerVorhandenAufText(nachVorDepot, serviceWorkerVorhanden !== undefined ? serviceWorkerVorhanden : false, datei);
  const bauplan = _rechtsraumBauplanEinsetzen(unsignierteModule || []);
  const klassifiziert = bauplan.module.map((m) => _unsigniertesModulKlassifizieren(m.roh, m.basisname));
  _erscheinungsbildVorBacken(nachServiceWorker, klassifiziert, datei);
  _formatModulePruefen(kernText, klassifiziert, datei);
  _inhaltModulePruefen(kernText, klassifiziert, datei);
  const nachSchutzliste = _pdfBoxesIntoText(_pdfSchutzlisteAufText(nachServiceWorker, klassifiziert, datei), klassifiziert, datei);
  // Der Grundstil trägt den Stil der Entwicklerleiste zwischen denselben Marken: er wird nach dem Einsetzen geschnitten wie der Kern oben.
  const mitStil = _grundstilAufText(nachSchutzliste, bauplan.module.map((m) => m.roh), datei);
  const nachGrundstil = mitEntwicklerleiste === true ? mitStil : _entwicklerleisteSchneiden(mitStil, datei);
  const { quelle: nachModulen, ergebnis } = _abWerkModuleAufText(nachGrundstil, klassifiziert, datei);
  const quelle = _zutatenlisteAufText(nachModulen, zutatenliste, unsignierteModule || [], datei);
  const roheModule = bauplan.module.map((m) => m.roh);
  const kopf = _metaBeschreibungAufText(_htmlLangAufText(quelle, roheModule, datei), roheModule, datei);
  const angaben = klassifiziert.filter((m) => m.roh.modulTyp === APP_ANGABEN_TYP || m.roh.modulTyp === 'grundstil').map((m) => m.basisname);
  const fertig = _vorStartTexteAufText(_appAngabenAufText(kopf, roheModule, datei), roheModule, datei);
  _fertigenTextPruefen(fertig, klassifiziert, datei);
  _ansageTextePruefen(fertig, roheModule, datei);
  _expiryRulePruefen(fertig, roheModule, datei);
  return { text: fertig, module: ergebnis.module.concat(bauplan.ergaenzungen, angaben), bauplanOffen: bauplan.bauplanOffen };
}

/* Lese-App je Rezept (04.12.2026): dieselben Module, nur in die Plätze, die auch in der Lese-App stehen (AB_WERK_REGIONEN, dateien).
   Dazu die Icons aus den App-Angaben (Bereich NAVICON). Sonst bekommt sie nichts aus dem Rezept; außerhalb der Plätze bleibt sie byte-gleich. */
/* Die Lese-App braucht vom Erscheinungsbild allein die PDF-Schriften, ihre Rückfallfamilie und Maße, Blatt und Listenpunkt ihres PDFs. Farben und Stil bleiben im Rezept, sonst stünde
   fremdes CSS als Text in der Lese-App. Ohne Schriften wird sie nicht gebaut: ihr PDF verlöre Schrift und PDF/A-Kennung. */
function erscheinungsbildNurSchriften(modul, name) {
  if (!Array.isArray(modul.schriften) || !modul.schriften.some((s) => s && s.pdf === true)) throw new Error('Erscheinungsbild-Modul ' + name + ' trägt keine PDF-Schrift, die Lese-App wird nicht gebaut.');
  const rueckfall = modul.pdf && modul.pdf.schrift ? modul.pdf.schrift.rueckfall : undefined;
  const leseblatt = modul.pdf && modul.pdf.masse ? modul.pdf.masse.leseblatt : undefined;
  const page = modul.pdf && modul.pdf.blatt ? modul.pdf.blatt.leseblatt : undefined, bullet = modul.pdf && modul.pdf.satzzeichen ? modul.pdf.satzzeichen.listenpunkt : undefined;
  const pdf = { ...(rueckfall ? { schrift: { rueckfall } } : {}), ...(leseblatt ? { masse: { leseblatt } } : {}),
    ...(page ? { blatt: { leseblatt: page } } : {}), ...(bullet ? { satzzeichen: { listenpunkt: bullet } } : {}) };
  return { modulTyp: modul.modulTyp, id: modul.id, schriften: modul.schriften, ...(Object.keys(pdf).length ? { pdf } : {}) };
}
/* MASSE DER PDF (23.12.2026): trägt das Erscheinungsbild des Rezepts eine Angabe unter `pdf.masse` nicht, nach der der Text fragt, wird
   nicht gebaut. Der schlichte Satz ohne Maße gilt nur für ein Erscheinungsbild, das eine Person selbst lädt. Die Namen stehen im Text:
   im Kern über _pdfBlattMasse und _pdfMass (`cardSheet`: Blatt, Schriftgrade und Farben, die der Kern sich von der Karte nennen lässt), in Lese-App und Studio zwischen …PdfMasse und dem Ende von readerSheetPdf und studioPdfBauen. */
function _pdfMasseGefragt(text, cardSheet) {
  const namen = new Set([...text.matchAll(/_pdfMass\('masse', '(\w+)'\)/g)].map((m) => m[1]));
  const gruppen = {};
  for (const m of text.matchAll(/\b(\w+) = _pdfBlattMasse\(doc, '(\w+)'/g)) gruppen[m[1]] = m[2];
  if (cardSheet) for (const m of text.matchAll(/\b(\w+) = _pdfBlattMasse\(doc, sheet\.page\)/g)) gruppen[m[1]] = cardSheet.page;
  for (const m of text.matchAll(/\b([A-Z]\w*)\.(?:laenge|jeGrad|block|luft|anteil|hat)\('(\w+)'/g)) if (gruppen[m[1]]) namen.add(gruppen[m[1]] + '.' + m[2]);
  const blatt = /\nfunction (?:lese|studio)PdfMasse\([\s\S]*?\n(?:async )?function (?:lesePdfBauen|readerSheetPdf|studioPdfBauen)\([\s\S]*?\n\}\n/.exec(text);
  if (blatt) for (const m of blatt[0].matchAll(/\b(?:blatt|M\.(\w+))\('(\w+)'/g)) namen.add((m[1] === 'block' ? 'studioblatt.' : 'leseblatt.') + m[2]);
  return [...namen];
}
/* The page of each document (`pdf.blatt`) and the signs the design sets (`pdf.satzzeichen`), asked for in the text through _pdfPage and _pdfSign.
   The unit stands in each call, the signs allowed in PDF_SIGNS; a call without 'pt' or 'mm' and a page with two units stop the build; whether the fonts carry a sign, _pdfSignsInFonts
   checks (outside this section). The sheet of reading app and studio has fixed edges: they must lie on its page. */
const PDF_PAGE_FORMATS = { a3: [297, 420], a4: [210, 297], a5: [148, 210], a6: [105, 148], letter: [215.9, 279.4], legal: [215.9, 355.6], 'government-letter': [203.2, 266.7] };   // mm
function _pdfNamesAsked(text, call) { return [...new Set([...text.matchAll(new RegExp('\\b' + call + "\\('(\\w+)'", 'g'))].map((m) => m[1]))]; }
// The pages the text asks for, with their unit: name → 'pt' or 'mm', or false (no unit, two units, a name nobody can read).
function _pdfPagesAsked(text, cardSheet) {
  const units = {};
  for (const [, first, second] of text.matchAll(/(?<!function )\b_pdfPage\(\s*([^,()]+?)\s*(?:,\s*([^,()]+?)\s*)?[,)]/g)) {
    const name = /^'\w+'$/.test(first) ? first.slice(1, -1) : first === '_CARD_SHEET.page' ? String((cardSheet || {}).page) : first;
    const unit = { "'pt'": 'pt', "'mm'": 'mm' }[second] || false;
    units[name] = Object.hasOwn(units, name) && units[name] !== unit ? false : unit;
  }
  return units;
}
function _pdfPartsMissing(text, pdf, cardSheet) {
  const own = (part, name) => (pdf && pdf[part] && Object.prototype.hasOwnProperty.call(pdf[part], name) ? pdf[part][name] : null);
  const literal = (re) => { const m = re.exec(text); return m ? m[1] : ''; };
  const units = _pdfPagesAsked(text, cardSheet), signs = [...literal(/\nconst PDF_SIGNS = '([^'\n]+)';\n/)];
  const page = (n, b) => !!b && Object.prototype.hasOwnProperty.call(PDF_PAGE_FORMATS, b.format) && !!units[n] && b.einheit === units[n];
  const fits = (n, b) => {
    const m = n === 'leseblatt' && own('masse', n), [w, h] = PDF_PAGE_FORMATS[b.format];
    return !m || !(m.rand + m.breite > w || m.unten > h);   // a measure that is missing is reported by its own name
  };
  const sign = (z) => typeof z === 'string' && signs.includes(z);
  // What the card names for its type and colours must be in the appearance.
  const entry = { groessen: (v) => typeof v === 'number' && v > 0, farben: (v) => Array.isArray(v) && v.length === 3 };
  const style = !cardSheet || !text.includes('function _sheetSurfaces(') ? [] : [['groessen', cardSheet.sizes], ['farben', cardSheet.colours]]
    .flatMap(([part, names]) => Object.values(names || {}).filter((n) => !entry[part](own(part, n))).map((n) => 'pdf.' + part + '.' + n));
  // The format the card falls back to is the one the appearance has.
  const card = cardSheet && text.includes('_CARD_SHEET.format') && page(cardSheet.page, own('blatt', cardSheet.page)) && own('blatt', cardSheet.page).format !== cardSheet.format
    ? ['pdf.blatt.' + cardSheet.page + '.format (card, sheet.format)'] : [];
  const pages = Object.keys(units).filter((n) => !page(n, own('blatt', n)) || !fits(n, own('blatt', n))).map((n) => 'pdf.blatt.' + n);
  return [...new Set(style)].concat(pages, card)
    .concat(_pdfNamesAsked(text, '_pdfSign').filter((n) => !sign(own('satzzeichen', n))).map((n) => 'pdf.satzzeichen.' + n))
    .concat(_pdfNamesAsked(text, '_pdfLetterCase').filter((n) => !['gross', 'wie-angegeben'].includes(own('schreibung', n))).map((n) => 'pdf.schreibung.' + n))
    .concat(_pdfNamesAsked(text, '_pdfWidthSigns').filter((n) => !(typeof own('schrift', n) === 'string' && own('schrift', n).trim())).map((n) => 'pdf.schrift.' + n));
}
function _pdfMassePflicht(text, modul, datei, cardSheet) {
  const masse = (modul && modul.pdf && modul.pdf.masse) || {};
  const fehlt = _pdfMasseGefragt(text, cardSheet).filter((n) => {
    const w = n.split('.').reduce((o, k) => (o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined), masse);
    return !(typeof w === 'number' && w >= 0 && isFinite(w));
  }).map((n) => 'pdf.masse.' + n).concat(_pdfPartsMissing(text, modul && modul.pdf, cardSheet));
  if (fehlt.length) throw new Error(datei + ': dem Erscheinungsbild „' + ((modul && modul.id) || '?') + '“ fehlen Maße der PDF, nicht gebaut: ' + fehlt.sort().join(', '));
}
function leseTextErzeugen(leseText, { unsignierteModule }) {
  const datei = 'vivodepot-lesen.html';
  _bibliothekenPflicht(leseText, datei);
  const bauplan = _rechtsraumBauplanEinsetzen(unsignierteModule || []);
  const klassifiziert = bauplan.module.map((m) => _unsigniertesModulKlassifizieren(m.roh, m.basisname))
    .map((m) => (m.roh.modulTyp === 'erscheinungsbild' ? { ...m, roh: erscheinungsbildNurSchriften(m.roh, m.basisname) } : m));
  if (leseText.includes(ERSCHEINUNGSBILD_REGION_BEGIN) && !klassifiziert.some((m) => m.roh.modulTyp === 'erscheinungsbild')) throw new Error(datei + ': das Rezept nennt kein Erscheinungsbild-Modul, die PDF-Schrift fehlt, nicht gebaut.');
  for (const m of klassifiziert) if (m.roh.modulTyp === 'erscheinungsbild') _pdfMassePflicht(leseText, m.roh, datei);
  const gefragt = _inhaltKennungen(leseText), zuordnungen = _zuordnungKennungen(leseText);   // nur die Tabellen, die die Lese-App liest
  const eigene = klassifiziert.filter(({ region, roh }) => !region || (region.modulTyp === 'inhalt' ? gefragt.has(roh.inhalt)
    : region.modulTyp !== 'formatZuordnung' || zuordnungen.has(roh.zuordnung)));
  const { quelle, ergebnis } = _abWerkModuleAufText(leseText, eigene, datei);
  // Der Hinweis der gesicherten Kopie und die Sprache des Dokuments: `vorStart` im Textsatz der Lese-App, eingesetzt wie im Kern.
  const vorStart = bauplan.module.map((m) => m.roh).filter((m) => m && m.modulTyp === 'textsatz-lese-app' && m.vorStart)
    .map((m) => ({ modulTyp: 'textsatz', texte: Object.fromEntries(Object.entries(m.vorStart).map(([k, w]) => ['strings:' + k + '.text', w])) }));
  const text = _vorStartTexteAufText(_appAngabenAufText(quelle, bauplan.module.map((m) => m.roh), datei), vorStart, datei);
  _inhaltModulePruefen(leseText, eigene, datei);
  _cardCheck(leseText, eigene.map((m) => m.roh), datei);
  _quickViewCheck(leseText, eigene.map((m) => m.roh), datei);
  _fertigenTextPruefen(text, eigene, datei);
  const leer = vorStartLeerePlaetze(text);
  if (leer.length) throw new Error(datei + ': Texte vor dem Start fehlen im Textsatz der Lese-App, nicht gebaut: ' + leer.join(', '));
  return { text, module: ergebnis.module };
}
/* ==PRODUKT_TEXT_ERZEUGEN:END== */
notfallKarteErwartungSetzen(() => require('./notfall-karte-module.js').notfallKarteModuleLesen());

/* ── Testfläche im Erzeugnis: verweigern auf dem Auslieferungsweg (U2-ADR-494, Wort der Gegenlesung 10.10.2026) ──────────────
   AUSSERHALB des gepinnten Abschnitts. Der Backschritt baut einen Kern ganz ohne KERN_TESTFLAECHE-Marken wie bisher (Rückwärtsregel) —
   dann bliebe die Fläche im Produkt. Darum prüft jeder Weg, der ein Erzeugnis AUSLIEFERT (konfektionieren ohne Test-Option,
   kern-ausliefern, beide Pages-Erzeugnisse), das fertige Ergebnis und verweigert es, wenn außerhalb von Kommentaren die Zuweisung
   der Fläche steht. Die Suite allein reichte nicht: sie sieht den heutigen Kern, nicht den Kern, aus dem gerade gebaut wird. */
// Kopfvermerk einer Testfassung aus tools/vier-produkte-erzeugen.js --mit-testflaeche (Wort der Gegenlesung 10.10.2026): wer eine
// solche Datei als Kern oder Produkt einspeist, bekommt sie auf keinem Auslieferungsweg durch.
const TESTFASSUNG_VERMERK = '<!-- TESTFASSUNG (U2-ADR-494): trägt die Test-Fläche window.__vdOeffentlich für Proben — nicht ausliefern -->';
function testflaecheImErzeugnis(text) {
  const t = String(text);
  return t.includes(TESTFASSUNG_VERMERK)
    || t.split('\n').some((z) => !/^\s*(\/\/|\/\*|\*)/.test(z) && /\bwindow\.__vdOeffentlich\s*=/.test(z));
}
function testflaecheVerweigern(text, wo) {
  if (testflaecheImErzeugnis(text)) throw new Error(wo + ': das Erzeugnis trägt die Test-Fläche window.__vdOeffentlich — ausgeliefert wird es so nicht (U2-ADR-494).');
  return text;
}

/* Leere Plätze der Texte vor dem Start: ein Erzeugnis ohne sie zeigte ohne JavaScript nichts. Gleiche Stellen wie testflaecheVerweigern. */
function vorStartPlaetzeVerweigern(text, wo) {
  const offen = vorStartLeerePlaetze(text);
  if (offen.length) throw new Error(wo + ': ' + offen.length + ' Texte vor dem Start sind leer (' + offen.join(', ') + '; kein Sprachmodul im Rezept) — ausgeliefert wird es so nicht.');
  return text;
}

/* ── Schriften des Erscheinungsbilds beim Bauen (v896) — AUSSERHALB des gepinnten Abschnitts ─────────────────────────────
   Bewusst nicht in _erscheinungsbildVorBacken: der Abschnitt oben ist byte-gleich ans Schwesterrepo gepinnt. Aufgerufen von
   tools/produkt-konfektionieren.js (konfektionieren) und tests/produkt-test-backen.js, VOR produktTextErzeugen.
   Dieselbe Prüfung wie der Kern (aus dem Kerntext, kein Spiegel, tools/lib/schriften-pruefen.js), dazu die Bau-Pflicht der
   Entscheidung (Produktentscheidung 02.10.2026: „die Template-Schrift ist der feste Rückfall“): JEDE Erscheinungsbild-Zutat trägt
   die Ab-Werk-Inter als PDF-Schrift — TTF, fsType ohne Bit 1/8/9, Deckung von R.pdfPflicht —, sonst baut das Produkt nicht. Ein Kern
   vor v896 kennt den Abschnitt nicht; dann ist hier nichts zu prüfen.
   PROFILSCHRIFT (Befund PDF-PROFILSCHRIFT-BAUPFLICHT-ZU-STRENG, 05.10.2026): die volle pdfPflicht gilt nur für die Ab-Werk-Inter
   (familie „Inter“), die Stufe 2 der Rückfallkette. Gemessen: einer reinen Latein-Hausschrift (Barlow) fehlten 276 der 634 Zeichen
   — sie kam nie ins PDF, obwohl die Rückfallkette zur Laufzeit (_pdfSchriftWaehlen im Kern) genau dafür da ist. Eine Profilschrift
   braucht Format (TTF) und fsType (beides prüft schon _ebSchriftenPruefen) und die Latein-Grunddeckung PDF_PROFIL_LATEIN:
   Basic Latin (U+0020–U+007E) und Latin-1 Supplement (U+00A0–U+00FF ohne das weiche Trennzeichen U+00AD, das vor dem Zeichnen
   entfällt). Das ist der Zeichenvorrat der Buchstaben, Ziffern und Satzzeichen der deutschen und englischen Oberfläche (ä ö ü ß é
   § ° « » …); die typografischen Zeichen darüber (– „ “ … €) und jedes Zeichen eines Namens wie „ł“ oder „ő“ deckt die Laufzeit:
   trägt die Profilschrift ein Zeichen des Depots oder der festen Texte nicht, setzt das ganze Dokument in Inter (_pdfDruckProbe). */
const PDF_PROFIL_LATEIN = Object.freeze((() => {
  const aus = [];
  for (let cp = 0x20; cp <= 0x7E; cp++) aus.push(cp);
  for (let cp = 0xA0; cp <= 0xFF; cp++) if (cp !== 0xAD) aus.push(cp);
  return aus;
})());
function pdfPflichtMenge(R) {
  const p = R.pdfPflicht || { bereiche: [], luecken: [], einzeln: [] };
  const aus = [];
  for (const [a, b] of p.bereiche) for (let cp = a; cp <= b; cp++) if (!p.luecken.includes(cp)) aus.push(cp);
  return aus.concat(p.einzeln);
}
/* The signs the text asks for (_pdfSign) must stand in the shipped Inter, otherwise the sheet could not be written: a font of the profile may
   lack them, the sheet then falls back to Inter (U2-ADR-473). An appearance without Inter must have them in every PDF font. The core
   brings the reader of the font tables (schriften-pruefen.js); reading app and studio use the core of the same repository. */
let _fontReader = null;
function _pdfSignsInFonts(text, modul, datei, reader) {
  const signs = _pdfNamesAsked(text, '_pdfSign').map((n) => [n, modul.pdf.satzzeichen[n]]);
  if (!signs.length) return;
  const sp = reader || _fontReader || (_fontReader = require('./schriften-pruefen.js').schriftenPrueferAusKern(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', 'vivodepot.html'), 'utf8')));
  const missing = [];
  const fonts = (modul.schriften || []).filter((x) => x && x.pdf === true && x.ergaenzung !== true), inter = fonts.filter((x) => x.familie === 'Inter');
  for (const s of inter.length ? inter : fonts) {
    const b = sp._ebB64Bytes(s.ttf), t = b && sp._ebTtfTabellen(b), cmap = t && sp._ebTtfCmap(t, b);
    if (!cmap) continue;   // an unreadable font is reported by _ebSchriftenPruefen
    for (const [n, z] of signs) if (!cmap.has(z.codePointAt(0))) missing.push('pdf.satzzeichen.' + n + ' (' + s.familie + ' ' + s.gewicht + ' ' + s.stil + ')');
  }
  if (missing.length) throw new Error(datei + ': eine PDF-Schrift des Erscheinungsbilds „' + modul.id + '“ trägt ein Zeichen der Gestaltung nicht, nicht gebaut: ' + missing.join(', '));
}
function erscheinungsbildSchriftenVorBacken(kernText, unsignierteModule, datei = 'vivodepot.html') {
  if (!kernText.includes('function _ebSchriftenFormPruefen(')) return;
  const modul = (unsignierteModule || []).map((m) => m.roh).find((r) => r && r.modulTyp === 'erscheinungsbild');
  if (!modul) return;
  // Page, type and colours of the card: from the recipe; whoever checks an appearance alone checks it against the card as shipped. An older kernel has no such
  // module, and its tree does not hold the file.
  _pdfMassePflicht(kernText, modul, datei, _cardSheetOf(unsignierteModule.map((m) => m.roh)) || (kernText.includes("inhaltAusModul('card'") ? _cardSheetOf([require('../inhalt-module/card-inhalt-modul.json')]) : undefined));
  const { schriftenPrueferAusKern } = require('./schriften-pruefen.js');
  const R = erscheinungsbildRegelnLesen(kernText);
  if (!R) throw new Error(datei + ': Block ERSCHEINUNGSBILD_REGELN fehlt oder ist leer — erst tools/lib/ab-werk-listen.js, dann bauen.');
  const sp = schriftenPrueferAusKern(kernText);
  const funde = modul.schriften !== undefined ? sp._ebSchriftenPruefen(modul.schriften, R).map((f) => (f.schluessel === null ? '-' : f.schluessel) + ': ' + f.grund) : [];
  const pdf = Array.isArray(modul.schriften) ? modul.schriften.filter((s) => s && s.pdf === true && s.stil === 'normal') : [];
  if (!pdf.length) funde.push('pdf-schrift-fehlt: das Erscheinungsbild „' + modul.id + '“ trägt keine PDF-Schrift (TTF, pdf: true, stil normal)');
  /* Rückfallkette (U2-ADR-473 W4): Stufe 2 ist die Ab-Werk-Inter. Jedes Erscheinungsbild trägt sie, auch eines mit eigener
     Profilschrift — sonst fiele ein Dokument mit einem Zeichen, das die Profilschrift nicht hat, gleich auf „kein PDF“. */
  else if (!pdf.some((s) => s.familie === 'Inter')) funde.push('pdf-inter-fehlt: das Erscheinungsbild „' + modul.id + '“ trägt keine Ab-Werk-Inter als PDF-Schrift (Rückfallstufe 2)');
  for (const s of pdf) {
    const b = sp._ebB64Bytes(s.ttf);
    const t = b && sp._ebTtfTabellen(b);
    const cmap = t && sp._ebTtfCmap(t, b);
    if (!cmap) continue;
    const inter = s.familie === 'Inter';
    // Eine Ergänzungsschrift (K10a, 17.12.2026: `ergaenzung: true`) setzt im Kern nur die Läufe, die die gewählte Schrift nicht
    // trägt; sie braucht keine Latein-Grunddeckung. Format und fsType prüft _ebSchriftenPruefen wie bei jeder Schrift.
    if (!inter && s.ergaenzung === true) continue;
    const fehlt = (inter ? pdfPflichtMenge(R) : PDF_PROFIL_LATEIN).filter((cp) => !cmap.has(cp));
    if (fehlt.length) funde.push(s.familie + ' ' + s.gewicht + ': ' + (inter ? 'pdf-deckung' : 'pdf-latein-deckung') + ' (' + fehlt.length + ' Zeichen, z. B. U+' + fehlt[0].toString(16).toUpperCase().padStart(4, '0') + ')');
  }
  if (funde.length) throw new Error('Erscheinungsbild ' + (modul.id || '?') + ' (' + datei + '): Schriften verletzen die Regeln des Kerns:\n  ' + funde.join('\n  '));
  _pdfSignsInFonts(kernText, modul, datei, sp);
}

module.exports = {
  HERKUNFTSORT_FELDER, _formatModulePruefen, _fertigenTextPruefen,
  AB_WERK_REGIONEN, _regionSpanne, _regionLinksseite, _regionIstReineNutzlast, _regionNutzlastSetzen,
  _unsigniertesModulKlassifizieren, _inhaltModulePruefen, _formatModulePruefen, _fertigenTextPruefen, _abWerkModuleAufText, _rechtsraumBauplanEinsetzen,
  VOR_DEPOT_MARKER_BEGIN, VOR_DEPOT_MARKER_ENDE, _vorDepotKonfigurationSpanne, _vorDepotKonfigurationAufText,
  SERVICE_WORKER_MARKER_BEGIN, SERVICE_WORKER_MARKER_ENDE, _serviceWorkerVorhandenSpanne, _serviceWorkerVorhandenAufText,
  PDF_SCHUTZLISTE_VOLL, _pdfSchutzlisteAufText, PDF_BOXES_FULL, _pdfBoxesIntoText, APP_ANGABEN_TYP, appAngabenLesen, appAngabenPlaetze, _appAngabenAufText, naviconLinksAusAngaben, webManifestLeer, webManifestFuellen,
  PRODUCT_LIMITS_MOST, notfallKarteErwartungSetzen, _handSheetsCheck, _questionSheetCheck, _cardCheck, _quickViewCheck, _formatListsCheck, _showcaseCheck, _documentRemindersCheck, produktTextErzeugen, leseTextErzeugen, erscheinungsbildNurSchriften, _pdfMasseGefragt, _pdfPagesAsked, _pdfMassePflicht, _pdfSignsInFonts, _sheetMandatoryCheck, META_BESCHREIBUNG_KENNUNG, _metaBeschreibungAufText, _regionDateien, ZUTATENLISTE_REGION, ZUTATEN_ARTEN, zutatenlisteFormFehler, zutatenlisteAusRezept, _zutatenlisteAufText, _grundstilAufText, _modulAngabenPruefen, _expiryRulePruefen, ENTWICKLERLEISTE_MARKEN, _entwicklerleisteSchneiden,
  KERN_TESTFLAECHE_MARKEN, _kernTestflaecheSchneiden, testflaecheImErzeugnis, testflaecheVerweigern, _vorStartTexteAufText, vorStartLeerePlaetze, vorStartNeutral, vorStartPlaetzeVerweigern, TESTFASSUNG_VERMERK, VOR_DEPOT_NACHLADEN_MARKEN, VOR_DEPOT_EINGEBACKEN, _vorDepotNachladenSchneiden,
  HERKUNFTSORT_BLOCK_ANFANG, HERKUNFTSORT_BLOCK_ENDE, herkunftsortBlockFinden, herkunftsortAngabenLesen, herkunftsortRezeptPruefen,
  erscheinungsbildRegelnLesen, _erscheinungsbildPruefen, _erscheinungsbildVorBacken, _ebStilPruefen, _ebLayoutPruefen, erscheinungsbildSchriftenVorBacken, pdfPflichtMenge, PDF_PROFIL_LATEIN,
};
