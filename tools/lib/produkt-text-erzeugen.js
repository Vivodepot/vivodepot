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
    kennung: 'AB_WERK_IPS_BEGLEITTEXT',
    begin: '/* AB_WERK_IPS_BEGLEITTEXT:BEGIN */',
    ende: '/* AB_WERK_IPS_BEGLEITTEXT:END */',
    nativerWert: 'null',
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
    // Die Textteile der Patientenverfügung (Eingangsformel, Klauseln, Bestätigung) und der Umschlag ihres Assistenten — EINE Datei,
    // EIN Objekt (kein Listen-Typ): { modulTyp, ..., dokumente: { pvBmj }, korpusWizard }, der Kern liest .dokumente. Die Schritte
    // stehen seit U2-ADR-507 (Nachtrag 29.10.2026) als Bauplan im Rechtsraum-Modul, der KI-Korpus in AB_WERK_KI_KORPUS.
    // Nativer Wert null: bei {} wirft _dokumenteAusBuendelMaterialisieren (gefunden === 0).
    modulTyp: 'dokumente',
    kennung: 'AB_WERK_DOKUMENTE_DE',
    begin: '/* AB_WERK_DOKUMENTE_DE:BEGIN */',
    ende: '/* AB_WERK_DOKUMENTE_DE:END */',
    nativerWert: 'null',
  },
  {
    // U2-ADR-507 (Nachtrag 29.10.2026): der KI-Korpus ist eigene Redaktion (U2-ADR-396), kein amtlicher Wortlaut, und steht darum
    // nicht im Rechtsraum-Modul, sondern in einer eigenen Datei: { modulTyp, ..., kiKorpus, korpusWizard }. EIN Objekt, nativer
    // Wert null. Reine Ab-Werk-Saat ohne Signatur und ohne Einlass: EINLASS_REGISTER kennt keinen Typ dafür.
    modulTyp: 'kiKorpus',
    kennung: 'AB_WERK_KI_KORPUS',
    begin: '/* AB_WERK_KI_KORPUS:BEGIN */',
    ende: '/* AB_WERK_KI_KORPUS:END */',
    nativerWert: 'null',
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
  },
]);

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

function _regionNutzlastSetzen(quelle, region, wert, datei) {
  const { innenStart, innenEnde } = _regionSpanne(quelle, region, datei);
  const neuerInnenText = '\n' + _regionLinksseite(region) + ' = ' + JSON.stringify(wert) + ';\n';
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
function _unsigniertesModulKlassifizieren(roh, basisname) {
  // Die Bauplan-Ergänzung hat keine eigene Region; `_rechtsraumBauplanEinsetzen` setzt sie vor dem Einbacken ins Rechtsraum-Modul ein.
  if (roh.modulTyp === 'rechtsraumBauplan') return { region: null, roh, basisname };
  const region = AB_WERK_REGIONEN.find((r) => r.modulTyp === roh.modulTyp);
  if (!region) throw new Error('Unbekannter modulTyp „' + roh.modulTyp + '" in ' + basisname + ' — keine Ab-Werk-Region dafür definiert.');
  return { region, roh, basisname };
}

/* DER BACKSCHRITT SELBST — reiner Text-Ersetzer auf BEREITS KLASSIFIZIERTEN Modul-Objekten,
   kein `fs`, kein Pfad. `dateiname` ist nur die Bezeichnung in einer Fehlermeldung (s.
   `_regionSpanne`), kein Lesevorgang. */
// In welchen Dateien eine Region steht (Lese-App je Rezept, 04.12.2026): ohne Angabe nur im Kern.
function _regionDateien(region) { return region.dateien || ['vivodepot.html']; }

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
      || region.modulTyp === 'dokumentModul' || region.modulTyp === 'standardVorlage'
      || region.modulTyp === 'angehoerigenVorlage' || region.modulTyp === 'rechtsraum' || region.modulTyp === 'sprachangebot' || region.modulTyp === 'rechtsraumTextsatz'
      || region.modulTyp === 'pruefmodul' || region.modulTyp === 'format' || region.modulTyp === 'feldUmzuege' || region.modulTyp === 'hilfeThemen';
    const wert = istListenTyp ? treffer.map((m) => m.roh) : treffer[0].roh;
    if (!istListenTyp && treffer.length > 1) {
      throw new Error('Mehr als ein ' + region.modulTyp + '-Modul in unsignierteModulDateien — ' + region.kennung + ' trägt genau eines.');
    }
    quelle = _regionNutzlastSetzen(quelle, region, wert, dateiname);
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
   in den Worker kopiert und läuft dort ohne eine zweite Datei. Der Block HERKUNFTSORT_ANGABEN steht im Kern-Text (erzeugt aus tools/herkunftsort-angaben.json, in jedem Träger
   byte-gleich); der Konfektionierer, die Prüfung (tools/herkunftsort-pruefen.js) und der Kern lesen dieselbe Stelle. tools/lib/herkunftsort-angaben.js führt diese Funktionen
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
  return JSON.parse(kernText.slice(a + ERSCHEINUNGSBILD_REGELN_ANFANG.length, e));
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
   Vertriebs-, Bestell- oder Preisangabe hineinkommt (Spezifikation 9.9). Dieselbe Prüfung liest der Kern (zutatenlisteGeprueft in
   vivodepot.html); tests/zutatenliste-im-depot.test.js hält beide gleich. Ein Kern ohne die Region (ein Stand vor ihr) bleibt unberührt. */
const ZUTATENLISTE_REGION = Object.freeze({
  kennung: 'AB_WERK_ZUTATENLISTE',
  begin: '/* AB_WERK_ZUTATENLISTE:BEGIN */',
  ende: '/* AB_WERK_ZUTATENLISTE:END */',
});
const ZUTATEN_ARTEN = Object.freeze(AB_WERK_REGIONEN.map((r) => r.modulTyp).concat(['rechtsraumBauplan']));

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

function produktTextErzeugen(kernText, { modulauswahl, vorDepotKonfigurationInhaltFn, unsignierteModule, serviceWorkerVorhanden, mitEntwicklerleiste, mitTestflaeche, zutatenliste }) {
  const datei = 'vivodepot.html';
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
  const { quelle: nachModulen, ergebnis } = _abWerkModuleAufText(nachServiceWorker, klassifiziert, datei);
  const quelle = _zutatenlisteAufText(nachModulen, zutatenliste, unsignierteModule || [], datei);
  const roheModule = bauplan.module.map((m) => m.roh);
  return { text: _metaBeschreibungAufText(_htmlLangAufText(quelle, roheModule, datei), roheModule, datei), module: ergebnis.module.concat(bauplan.ergaenzungen), bauplanOffen: bauplan.bauplanOffen };
}

/* Lese-App je Rezept (04.12.2026): dieselben Module, nur in die Plätze, die auch in der Lese-App stehen (AB_WERK_REGIONEN, dateien).
   Die Lese-App bekommt sonst nichts aus dem Rezept; außerhalb der Plätze bleibt sie byte-gleich. */
function leseTextErzeugen(leseText, { unsignierteModule }) {
  const datei = 'vivodepot-lesen.html';
  const bauplan = _rechtsraumBauplanEinsetzen(unsignierteModule || []);
  const klassifiziert = bauplan.module.map((m) => _unsigniertesModulKlassifizieren(m.roh, m.basisname));
  const { quelle, ergebnis } = _abWerkModuleAufText(leseText, klassifiziert, datei);
  return { text: quelle, module: ergebnis.module };
}
/* ==PRODUKT_TEXT_ERZEUGEN:END== */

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
function erscheinungsbildSchriftenVorBacken(kernText, unsignierteModule, datei = 'vivodepot.html') {
  if (!kernText.includes('function _ebSchriftenFormPruefen(')) return;
  const modul = (unsignierteModule || []).map((m) => m.roh).find((r) => r && r.modulTyp === 'erscheinungsbild');
  if (!modul) return;
  const { schriftenPrueferAusKern } = require('./schriften-pruefen.js');
  const R = erscheinungsbildRegelnLesen(kernText);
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
}

module.exports = {
  AB_WERK_REGIONEN, _regionSpanne, _regionLinksseite, _regionIstReineNutzlast, _regionNutzlastSetzen,
  _unsigniertesModulKlassifizieren, _abWerkModuleAufText, _rechtsraumBauplanEinsetzen,
  VOR_DEPOT_MARKER_BEGIN, VOR_DEPOT_MARKER_ENDE, _vorDepotKonfigurationSpanne, _vorDepotKonfigurationAufText,
  SERVICE_WORKER_MARKER_BEGIN, SERVICE_WORKER_MARKER_ENDE, _serviceWorkerVorhandenSpanne, _serviceWorkerVorhandenAufText,
  produktTextErzeugen, leseTextErzeugen, META_BESCHREIBUNG_KENNUNG, _metaBeschreibungAufText, _regionDateien, ZUTATENLISTE_REGION, ZUTATEN_ARTEN, zutatenlisteFormFehler, zutatenlisteAusRezept, _zutatenlisteAufText, ENTWICKLERLEISTE_MARKEN, _entwicklerleisteSchneiden,
  KERN_TESTFLAECHE_MARKEN, _kernTestflaecheSchneiden, testflaecheImErzeugnis, testflaecheVerweigern, TESTFASSUNG_VERMERK, VOR_DEPOT_NACHLADEN_MARKEN, VOR_DEPOT_EINGEBACKEN, _vorDepotNachladenSchneiden,
  HERKUNFTSORT_BLOCK_ANFANG, HERKUNFTSORT_BLOCK_ENDE, herkunftsortBlockFinden, herkunftsortAngabenLesen, herkunftsortRezeptPruefen,
  erscheinungsbildRegelnLesen, _erscheinungsbildPruefen, _erscheinungsbildVorBacken, _ebStilPruefen, _ebLayoutPruefen, erscheinungsbildSchriftenVorBacken, pdfPflichtMenge, PDF_PROFIL_LATEIN,
};
