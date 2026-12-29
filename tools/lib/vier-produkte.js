'use strict';
/* ════════════════════════════════════════════════════════════════════════════
   vier-produkte.js — die Zusammensetzung der vier Produkte + die Deutsch-Leck-
   Messung (07.09.2026, direkt aus der Ansage)
   ────────────────────────────────────────────────────────────────────────────
   ANDERS ALS tools/produkt-konfektionieren.js (das bewusst NICHTS über Privat/
   Pro/D/E weiß): HIER steht die Zusammensetzung, weil sie für diesen
   Zug ausdrücklich entschieden hat — "Was ich entscheide, damit du nicht
   rätst: Pro ist in diesem Zug das Geschäftsführerinnen-Notfallmappen-Modul."
   Das ist eine benannte, nachvollziehbare Entscheidung, keine Vermutung.

   DE TRÄGT KEIN DOCKBARES SPRACHMODUL — gemessen, nicht übersehen: `sprache:
   'de'` bleibt im gemeinsamen Einlassweg reserviert (U2-ADR-285/359, s.
   docs/adr/vivodepot-U2-ADR-361-…), auch über den unsignierten Weg
   (`_textsatzModuleAusDepotAnmelden` ruft `textsatzModulPruefen` erneut auf —
   ZWEITE Durchsetzungsstelle, nicht nur am ersten Einlass). Die DE-Produkte
   bleiben darum beim eingebauten Rückfall (der ohnehin Deutsch ist) — kein
   Zweitweg dafür gebaut, wie angeordnet.

   EN UND DAS PRO-MODUL SIND UNSIGNIERT, ABSICHTLICH — wörtlich der Weg, für
   den `ein nicht öffentliches Werkzeug` sein Modul baut ("UNSIGNIERT,
   BEWUSST … kein nurGeprueft"): Vivodepots eigene Module, kein Fremdmodul,
   kein Zertifikatsweg nötig. Ausgeliefert als Begleitdatei neben dem Gerüst
   (tools/produkt-konfektionieren.js, `unsignierteModulDateien`) — die
   Bürgerin/Produktentscheidung dockt sie über den bestehenden, funktionierenden Weg
   (Einstellungen → Module → Einlassen), kein Vor-Depot-Kanal, keine Signatur.
   ════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');
const { vorlageAufloesen, sammelAufloesen, vorlagenOrdnerAufloesen } = require('./vorlage-aufloesen.js');

const REPO = path.join(__dirname, '..', '..');

const EN_MODUL_PFAD = path.join(REPO, 'tools', 'textsatz-en-modul.json');
const DE_MODUL_PFAD = path.join(REPO, 'tools', 'textsatz-de-modul.json');
// Das Sprachmodul von Pro (21.10.2026): das gemeinsame Modul mit eigenen Startseitensätzen statt der Lebenslagen von Privat,
// erzeugt aus dem gemeinsamen Modul und einer kleinen Ersetzungsliste; es gehört zum Pro-Produkt wie dessen Vorlagen.
const DE_PRO_MODUL_PFAD = path.join(REPO, 'tools', 'textsatz-de-pro-modul.json'); // zuschnitt-privat: nur der Produktbau von Pro liest diesen Pfad
const EN_PRO_MODUL_PFAD = path.join(REPO, 'tools', 'textsatz-en-pro-modul.json'); // zuschnitt-privat: nur der Produktbau von Pro liest diesen Pfad
// Abgeleitete Sprachmodule (25.10.2026): EINE Liste Ziel → Quelle für den Erzeuger und für jeden Prüfer, der über die
// Sprachmodule zählt. Ein abgeleitetes Modul ist das Quellmodul mit wenigen ersetzten Sätzen; es ist byte-gleich mit der
// Ausgabe seines Erzeugers (eine Drift-Probe verlangt es). Ein Prüfer zählt seine Vorkommen darum über die Quelle, nicht doppelt.
const ABGELEITETE_SPRACHMODULE = Object.freeze([
  Object.freeze({ sprache: 'de', ziel: DE_PRO_MODUL_PFAD, quelle: DE_MODUL_PFAD }),
  Object.freeze({ sprache: 'en', ziel: EN_PRO_MODUL_PFAD, quelle: EN_MODUL_PFAD }),
]);
// Die Quelle eines abgeleiteten Sprachmoduls (absoluter Pfad), sonst null.
function abgeleitetesSprachmodulQuelle(abs) {
  const e = ABGELEITETE_SPRACHMODULE.find((x) => x.ziel === path.resolve(abs));
  return e ? e.quelle : null;
}
// Das Vor-Depot-Sprachangebot (U2-ADR-428): die Kennungen der Schirme vor dem Depot in der zweiten Sprache. Das deutsche Produkt trägt es (der „English“-Knopf); ein
// englisches Produkt hat Englisch als seine Sprache und braucht es nicht. modulTyp `sprachangebot`, Region AB_WERK_SPRACHANGEBOT_QUELLEN.
const SPRACHANGEBOT_EN_PFAD = path.join(REPO, 'tools', 'sprachangebot-en-vordepot-modul.json');
// Pro trägt ein eigenes Sprachangebot (29.10.2026): dasselbe Vor-Depot-Modul mit den Startseitensätzen von Pro. Mit dem gemeinsamen
// zeigte pro-de nach „English“ Tagline und Unterzeile von Privat. Erzeugt wie die Pro-Sprachmodule, vom selben Erzeuger.
const SPRACHANGEBOT_EN_PRO_PFAD = path.join(REPO, 'tools', 'sprachangebot-en-vordepot-pro-modul.json'); // zuschnitt-privat: nur der Produktbau von Pro liest diesen Pfad
const ABGELEITETE_SPRACHANGEBOTE = Object.freeze([
  Object.freeze({ sprache: 'en', ziel: SPRACHANGEBOT_EN_PRO_PFAD, quelle: SPRACHANGEBOT_EN_PFAD }),
]);
const PRO_MODUL_PFAD = path.join(REPO, 'tools', 'templates', 'vivodepot-pro-geschaeftsfuehrerin-notfallmappe-logikmodul.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
// "Pro-Achse englisch" (08.09.2026): pro-en zeigte bislang die deutsche Prosa des
// Logikmoduls, weil derselbe PRO_MODUL_PFAD wie pro-de gedockt wurde — kein EN-Zwilling
// existierte. Behalten über die U2-ADR-421-Umstellung hinweg (.09.2026):
// die Rubriken-Labels der sechs pro-*-Sektoren laufen weiterhin über den additiven EN-Sprachweg
// (die sechs `<bereichId>.label`-Schlüssel in EN_MODUL_PFAD), nur ihre STRUKTUR kommt jetzt über
// bereichsErsatz statt über ein separates Bereichs-Modul (s. u.).
const PRO_MODUL_PFAD_EN = path.join(REPO, 'tools', 'templates', 'vivodepot-pro-geschaeftsfuehrerin-notfallmappe-logikmodul-en.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
// U2-ADR-421-Nachtrag (08.09.2026, „Pro-Produkt ersetzt statt ergänzt") — LÖST AB,
// NICHT ERGÄNZT: ein früheres `PRO_BEREICH_MODUL_PFAD` (normales `bereich`-Modul, das die sechs
// pro-*-Sektoren NEBEN den 13 privaten einließ, s. git-Historie) ist entfallen. Der Befund, der
// dazu führte: die wollten von Anfang an ERSATZ, nicht Ergänzung — „VD Pro"
// zeigt sechs Firmen-Bereiche, keine neunzehn. `bereichsErsatz` (U2-ADR-348) trägt genau das. Ein
// Pro-Logikmodul referenziert weiterhin eigene Sektor-IDs (z. B. 'pro-vertretung-vollmachten') —
// die stehen jetzt über `PRO_BEREICHS_ERSATZ_PFAD` in SEKTOR_BY_ID, nicht mehr über ein
// separates Bereichs-Modul.
const PRO_BEREICHS_ERSATZ_PFAD = path.join(REPO, 'tools', 'templates', 'vivodepot-pro-geschaeftsfuehrerin-notfallmappe-bereichsersatz.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
// U2-ADR-421-Nachtrag (08.09.2026) — die echten Feldinhalte (tools/betriebssatz-inhalte.js),
// über die achte Ab-Werk-Saat (AB_WERK_VORLAGEN_QUELLEN) eingebacken, je Sprache eine Datei.
const PRO_VORLAGE_DE_PFAD = path.join(REPO, 'tools', 'templates', 'vivodepot-pro-geschaeftsfuehrerin-notfallmappe-vorlage-de.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
const PRO_VORLAGE_EN_PFAD = path.join(REPO, 'tools', 'templates', 'vivodepot-pro-geschaeftsfuehrerin-notfallmappe-vorlage-en.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
// Das Template NOTAR im Pro-Modul (DoD: „das Pro-Modul in beiden Sprachen, dort das Template Notar“; U2-ADR-287, § 39–45 BNotO): ein
// `logikModul` (Listen-Typ, steht neben dem Geschäftsführerin-Logikmodul). Je Sprache eine Datei (pro-de: deutsch, pro-en: englisch).
// Ein TEMPLATE steht im Rezept in `templates`, nicht in `bereichsmodule` (U2-ADR-427): darum das eigene Feld `templatePfade` am Produkt,
// nicht `modulPfade`. Die Kennung `notar` steht im Dateinamen, so erkennt sie tools/dod-v1-rezepte-pruefen.js.
const PRO_NOTAR_TEMPLATE_PFAD_DE = path.join(REPO, 'tools', 'templates', 'vivodepot-pro-notar-kanzleivertretung-logikmodul.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
const PRO_NOTAR_TEMPLATE_PFAD_EN = path.join(REPO, 'tools', 'templates', 'vivodepot-pro-notar-kanzleivertretung-logikmodul-en.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
/* Die Auszüge je Empfänger (Pro P5, 24.10.2026): Steuerberatung, Bank, Nachfolge und zwei Vorlagen zum Informieren von Kundschaft und
   Belegschaft. Je Sprache eine `logikModul`-Datei, in `templatePfade` wie Erbschein und Zugang; das Regal des Pro-Bereichs zeigt jedes
   davon als Karte (U2-ADR-332). Die Reihenfolge ist die der Karten. */
const PRO_AUSZUG_KENNUNGEN = Object.freeze(['pro-auszug-steuerberatung', 'pro-auszug-bank', 'pro-auszug-nachfolge', 'pro-vorlage-kunden-informieren', 'pro-vorlage-belegschaft-informieren']);
const PRO_AUSZUG_PFADE_DE = Object.freeze(PRO_AUSZUG_KENNUNGEN.map((k) => path.join(REPO, 'tools', 'templates', 'vivodepot-' + k + '-logikmodul.json'))); // zuschnitt-privat: nur der Produktbau liest diese Pfade; öffentlich gibt es Pro nicht
/* Ein Logikmodul, dessen Sprache im Textsatz steht (Daten unter `dok:<id>`, tools/pro-dok-textsatz-backen.js), hat nur noch ein Template;
   pro-en nennt dann dieselbe Datei wie pro-de, die englischen Texte kommen aus dem Textsatz-Modul. Die übrigen behalten ihr -en-Template. */
const PRO_DOK_DATEN_PFAD = path.join(REPO, 'tools', 'textsatz-en-pro-dok-daten.js'); // zuschnitt-privat: nur der Produktbau liest diese Daten; öffentlich gibt es Pro nicht
// Im öffentlichen Zuschnitt und in Teilkopien des Repos fehlt die Datei; dann gibt es keine Pro-Vorlage, deren Sprache im Textsatz steht.
const { TEXTSATZ_EN_PRO_DOK } = fs.existsSync(PRO_DOK_DATEN_PFAD) ? require(PRO_DOK_DATEN_PFAD) : { TEXTSATZ_EN_PRO_DOK: {} };
const PRO_DOK_IM_TEXTSATZ = new Set(require('./logikmodul-textsatz.js').logikModulIds(TEXTSATZ_EN_PRO_DOK));
const proDokEnText = (schluessel) => TEXTSATZ_EN_PRO_DOK[schluessel]; // englischer Text eines Pro-Dokuments unter `dok:<id>…`, damit Proben die Daten-Datei nicht selbst nennen
const logikModulPfadEn = (k) => path.join(REPO, 'tools', 'templates', 'vivodepot-' + k + (PRO_DOK_IM_TEXTSATZ.has(k) ? '-logikmodul.json' : '-logikmodul-en.json')); // zuschnitt-privat: nur der Produktbau liest diese Pfade; öffentlich gibt es Pro nicht
const PRO_AUSZUG_PFADE_EN = Object.freeze(PRO_AUSZUG_KENNUNGEN.map(logikModulPfadEn)); // zuschnitt-privat: nur der Produktbau liest diese Pfade; öffentlich gibt es Pro nicht
/* Zwei Pro-Vorlagen (Posten E2, 25.10.2026): je Sprache eine `logikModul`-Datei in
   `templatePfade` hinter den Auszügen, wie diese als Karte im Regal des Pro-Bereichs. Eigene Liste, weil die Auszüge je Empfänger (P5) für sich
   gezählt werden. Teil A ist der Text zum Ausfüllen und Unterschreiben, Teil B die Arbeitshilfe aus dem Depot. */
const PRO_E2_VORLAGE_KENNUNGEN = Object.freeze(['pro-vorlage-vollmacht-betrieb', 'pro-vorlage-uebergabeprotokoll']);
const PRO_E2_VORLAGE_PFADE_DE = Object.freeze(PRO_E2_VORLAGE_KENNUNGEN.map((k) => path.join(REPO, 'tools', 'templates', 'vivodepot-' + k + '-logikmodul.json'))); // zuschnitt-privat: nur der Produktbau liest diese Pfade; öffentlich gibt es Pro nicht
const PRO_E2_VORLAGE_PFADE_EN = Object.freeze(PRO_E2_VORLAGE_KENNUNGEN.map(logikModulPfadEn)); // zuschnitt-privat: nur der Produktbau liest diese Pfade; öffentlich gibt es Pro nicht
// Entscheidung 16.09.2026 (U2-ADR-398): die Bereiche aller Vivodepot-Produkte, in JEDES Produkt
// gebacken — erzeugt aus den Bereichsersätzen unten (ein nicht öffentliches Werkzeug).
const BEREICHE_BEKANNT_PFAD = path.join(REPO, 'tools', 'vivodepot-bereiche-bekannt.json');
// Dieselbe Nutzlast mit den Texten der Pro-Bereiche je Sprache (12.12.2026, U2-ADR-398): das Produkt backt sie, wo es sie gibt.
const BEREICHE_BEKANNT_MIT_TEXTEN_PFAD = path.join(REPO, 'tools', 'vivodepot-bereiche-bekannt-mit-texten.json'); // zuschnitt-privat: öffentlich fehlt die Datei, das Produkt backt dann die Fassung ohne Texte
const BEREICHE_BEKANNT_PRODUKT = fs.existsSync(BEREICHE_BEKANNT_MIT_TEXTEN_PFAD) ? BEREICHE_BEKANNT_MIT_TEXTEN_PFAD : BEREICHE_BEKANNT_PFAD;
// Vivodepots eigene Marke als Modul (13.12.2026, Kern ohne Inhalte): Name, Domain, Farben und die Adressen der Wege
// (Aktualisierungen, QR-Leser, Ablage, Abholen, Zurücknehmen, Pod-Brücke). Jedes Produkt backt sie in AB_WERK_BRANDING_PRODUKT;
// ein White-Label-Produkt backt stattdessen sein eigenes Marken-Modul.
const MARKE_VIVODEPOT_PFAD = path.join(REPO, 'tools', 'marken', 'vivodepot-marke.json');
/* Der Bedingungskatalog ab Werk (22.12.2026, Entscheidung 19.12.2026; Region AB_WERK_BEDINGUNGSKATALOG). Alle vier Produkte tragen
   denselben; der Kern ohne Rezept hat keinen. */
const BEDINGUNGSKATALOG_PFAD = path.join(REPO, 'tools', 'bedingungskatalog', 'vivodepot-bedingungskatalog.json');
// Die Bereiche der Berufsmodule zum Benennen (modulTyp bereicheBenennen, 20.10.2026): eine eigene Zutat jedes Produkts, nur in
// Anzeigeform, eingespeist wie eine Mitschrift aus einer Datei; erzeugt vom selben (nicht öffentlichen) Werkzeug wie die Datei oben. Öffentlich fehlt sie.
const BEREICHE_BENENNEN_PFAD = path.join(REPO, 'tools', 'berufsmodule-benennen', 'vivodepot-bereiche-benennen.json'); // zuschnitt-privat: öffentlich fehlt der Ordner, das Produkt backt dann keine
const BEREICHE_BENENNEN_PRODUKT = fs.existsSync(BEREICHE_BENENNEN_PFAD) ? BEREICHE_BENENNEN_PFAD : null;

// Schnitt-Vorbereitung (17.09.2026, DoD-Register-Umbau, U2-ADR-345-Familie): AB_WERK_BEREICH_QUELLEN
// wird beim Schnitt die einzige Quelle für `bereiche` — modulTyp:'bereich'-Dateien, über
// modulDateienFuer() wie jedes andere unsignierte Modul eingespeist (tools/lib/produkt-text-
// erzeugen.js klassifiziert nach dem eigenen `modulTyp` jeder Datei, listenTyp: mehrere Dateien
// bestehen nebeneinander). Privat bekommt die dreizehn nativen (bisher BUERGERMODUL_BUENDEL.
// bereiche + BEREICH_QUELLEN_EINGEBAUT/„wohnen"), Pro bekommt NUR die sechs Firmen-Bereiche
// (-96, gegengeprüft) — „VD Pro" zeigt sechs Bereiche, keine dreizehn (s. PRO_BEREICHS_ERSATZ_PFAD-
// Kommentar oben); `bereichsErsatzPfad` wird für Pro damit überflüssig (null unten).
const BEREICH_TEMPLATE_VERZEICHNIS = path.join(REPO, 'tools', 'bereich-templates'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
const BEREICH_TEMPLATE_PFADE_PRIVAT_13 = Object.freeze([
  'vivodepot-administration.json', 'vivodepot-advanceCare.json',
  'vivodepot-education.json', 'vivodepot-emergencyPreparedness.json', 'vivodepot-finance.json',
  'vivodepot-health.json', 'vivodepot-housing.json', 'vivodepot-identity.json',
  'vivodepot-mobility.json', 'vivodepot-people.json', 'vivodepot-personal.json',
  'vivodepot-socialInsurance.json',
  'vivodepot-pets.json',   // U2-ADR-479: der vierzehnte native Bereich (Tiere, Cluster Alltag); der Name „_13“ bleibt Kennung
  // U2-ADR-517: `assets` ist aufgelöst (Felder in housing, finance und education).
].map((datei) => path.join(BEREICH_TEMPLATE_VERZEICHNIS, datei)));
const BEREICH_TEMPLATE_PFADE_PRO_6 = Object.freeze([
  // Reihenfolge = Reihenfolge in der Leiste (Bereichsgerüst 01.11.2026); der Name „_6“ bleibt Kennung, es sind zwölf Bereiche.
  'vivodepot-pro-vertretung-vollmachten.json', 'vivodepot-pro-gesellschaft-nachfolge.json',
  'vivodepot-pro-kontakte-vertretungsplan.json', 'vivodepot-pro-finanzen-verbindlichkeiten.json',
  'vivodepot-pro-betrieb-zugaenge.json', 'vivodepot-pro-register-meldungen.json',
  'vivodepot-pro-beschaeftigte-arbeitsschutz.json', 'vivodepot-pro-post-kommunikation.json',
  'vivodepot-pro-datenschutz.json', 'vivodepot-pro-geschaeftsbeziehungen.json',
  'vivodepot-pro-raeume-sachwerte.json', 'vivodepot-pro-aufbewahrung-ordnung.json',
].map((datei) => path.join(BEREICH_TEMPLATE_VERZEICHNIS, datei)));
// Nachtrag 17.09.2026 (Entscheidung: Pro nutzt den nativen `identity` statt eines eigenen
// `pro-identitaet` — der einzige Überschneidungspunkt zu den 13 privaten Bereichen, sonst
// keiner). Gemessen 18.09.2026: ohne diese Zeile fehlt `identity` in Pro vollständig — die
// alte `pro-identitaet`-Übernahme lief über PRO_BEREICHS_ERSATZ_PFAD, das seit dem Schnitt
// für Pro nie eingebunden wird (bereichsErsatzPfad: null unten). Nur DIESE eine der 13
// nativen Dateien, nicht die restlichen zwölf — Pro zeigt sieben Bereiche, keine neunzehn.
// Pro führt die Firma in der Identität (Bereichsgerüst 01.11.2026): eine eigene Fassung mit der Gruppe „Die Firma“; die private bleibt unverändert.
const BEREICH_TEMPLATE_PFAD_IDENTITY_PRO = path.join(BEREICH_TEMPLATE_VERZEICHNIS, 'vivodepot-identity-pro.json'); // zuschnitt-privat: wie der Pfad darüber
const BEREICH_TEMPLATE_PFAD_IDENTITY = path.join(BEREICH_TEMPLATE_VERZEICHNIS, 'vivodepot-identity.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)

// Schnitt-Vorbereitung (17.09.2026) — Gegenstück für `dokumentModule`: dieselben vier amtlichen
// Dokumentmodule (PV/KI/Vollmacht/Betreuung) in JEDEM Produkt, sprach-/produktunabhängig wie
// die Standardvorlagen. Die vier `vivodepot-standardvorlage-*.json`-Dateien im selben
// Verzeichnis sind seit dem Gerüst-Schnitt S4 verdrahtet (STANDARD_VORLAGEN_PFADE_4 unten).
const DOKUMENT_MODUL_VERZEICHNIS = path.join(REPO, 'tools', 'dokument-module'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
/* Gerüst-Schnitt S4 (21.09.2026): die vier amtlichen Standardvorlagen stehen nicht im Gerüst, sondern als
   `standardVorlage`-Moduldateien im Rezept jedes Produkts. DIE REIHENFOLGE IST FEST und ist Inhalt, kein Zufall: die Vorlagen-Listung
   im Kern folgt der Reihenfolge, in der die Region gebacken wird (patientenverfuegung, betreuungsverfuegung, vorsorgevollmacht,
   organspende — wie sie vor dem Schnitt im Gerüst standen). Alphabetisch (wie readdirSync sie liefert) ergäbe eine andere Listung;
   gemessen: mit dieser Reihenfolge ist STANDARD_VORLAGEN deepStrictEqual zu dem Stand vor dem Schnitt. Wer sie sortiert, ändert, was
   die Bürgerin in welcher Reihenfolge sieht. */
const STANDARD_VORLAGEN_PFADE_4 = Object.freeze(['patientenverfuegung', 'betreuungsverfuegung', 'vorsorgevollmacht', 'organspende']
  .map((name) => path.join(REPO, 'tools', 'dokument-module', 'vivodepot-standardvorlage-' + name + '.json'))); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)

const DOKUMENT_MODUL_PFADE_4 = Object.freeze([
  'vivodepot-dokumentmodul-patientenverfuegung.json', 'vivodepot-dokumentmodul-ki-verfuegung.json',
  'vivodepot-dokumentmodul-vorsorgevollmacht.json', 'vivodepot-dokumentmodul-betreuungsverfuegung.json',
].map((datei) => path.join(DOKUMENT_MODUL_VERZEICHNIS, datei)));

// Gerüst-Schnitt S2/S6 (20.09.2026): die Dokument-Wortlaute, vormals im Kern, jetzt eine Moduldatei (modulTyp
// 'dokumente'), in jedem Bürgerprodukt. Seit U2-ADR-507 (Nachtrag 29.10.2026) trägt sie nur noch die Textteile der Patientenverfügung
// und den Umschlag ihres Assistenten; die Schritte von Patientenverfügung und Vollmacht stehen als Bauplan im Rechtsraum-Modul.
const DOKUMENTE_DE_PFAD = path.join(DOKUMENT_MODUL_VERZEICHNIS, 'vivodepot-dokumente-de.json');
// U2-ADR-507 (Nachtrag 29.10.2026): der KI-Korpus ist eigene Redaktion (U2-ADR-396) und steht in einer eigenen Moduldatei (modulTyp
// 'dokumente', seit 24.12.2026 derselbe Typ wie die Datei darüber), in jedem Bürgerprodukt; Pro trägt ihn nicht.
const KI_KORPUS_PFAD = path.join(DOKUMENT_MODUL_VERZEICHNIS, 'vivodepot-ki-korpus.json');
// Pro P2 (24.10.2026, U2-ADR-243 §9): Pro bietet keine Gesundheit an und trägt kein Dokumentmodul; diese schlanke Datei hält nur die
// Schritte der Patientenverfügung, damit vorhandene Festlegungen ruhend lesbar bleiben. Seit U2-ADR-507 ist sie eine Bauplan-Ergänzung
// (modulTyp 'rechtsraumBauplan') mit dem Bauplan der Patientenverfügung allein.
const PRO_DOKUMENTE_FESTLEGUNGEN_PFAD = path.join(DOKUMENT_MODUL_VERZEICHNIS, 'vivodepot-pro-dokumente-festlegungen.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad
// Gerüst-Schnitt S3 (20.09.2026): der deutsche Rechtsraum-Katalog ist eine Moduldatei, in jedem Produkt.
const RECHTSRAUM_DE_PFAD = path.join(REPO, 'tools', 'rechtsraum-de-modul.json');
// Die Texte des Rechtsraums DE je Sprache (03.12.2026): ein Modul je Sprache, das Rezept wählt sie mit dem Rechtsraum-Modul.
const RECHTSRAUM_TEXTSATZ_DE_PFADE = Object.freeze(['de', 'en'].map((sp) => path.join(REPO, 'tools', 'rechtsraum-textsatz-' + sp + '-de-modul.json')));
/* U2-ADR-507 (Nachtrag 29.10.2026): der Bauplan von Patientenverfügung und Vollmacht wird nicht mit dem Rechtsraum-Modul
   veröffentlicht. Er steht in Bauplan-Ergänzungen (modulTyp 'rechtsraumBauplan'), die der Produktbau in das Rechtsraum-Modul
   einsetzt (tools/lib/produkt-text-erzeugen.js). Gefunden werden sie nach ihrem Modultyp im Ordner der Dokumentvorlagen, ohne die
   schlanke Datei von Pro; im öffentlichen Zuschnitt ist das der Ordner der erfundenen Gegenstücke (tools/lib/vorlage-aufloesen.js,
   Entscheidung 17.10.2026: jede Prosa erfunden). Fehlt auch er, ist die Liste leer, und der Produktbau meldet den Bauplan als offen.
   Die Liste entsteht beim Laden dieser Datei. Werkzeuge, die sie in einer Teilkopie des Repos laden (etwa die Rot-Beweise der
   Farbprobe), haben den Ordner nicht; dort bleibt die Liste leer, statt dass das Laden abbricht. */
function rechtsraumBauplanPfade(verzeichnis) {
  let ordner = verzeichnis;
  if (!ordner) {
    try { ordner = vorlagenOrdnerAufloesen(REPO, DOKUMENT_MODUL_VERZEICHNIS); } catch (_) { return []; }
  }
  if (!ordner || !fs.existsSync(ordner)) return [];
  return fs.readdirSync(ordner).filter((n) => n.endsWith('.json')).sort()
    .map((n) => path.join(ordner, n))
    .filter((p) => path.basename(p) !== path.basename(PRO_DOKUMENTE_FESTLEGUNGEN_PFAD) && JSON.parse(fs.readFileSync(p, 'utf8')).modulTyp === 'rechtsraumBauplan');
}
const RECHTSRAUM_BAUPLAN_PFADE = Object.freeze(rechtsraumBauplanPfade());
/* Das Erscheinungsbild (U2-ADR-473 Nachtrag, v894, 02.10.2026): das Gerüst trägt keine Erscheinungswerte, jedes Produkt bekommt
   sie als Zutat `erscheinungsbildModul`. Heute tragen alle vier Produkte dasselbe Modul „heute" — gebaut aus
   tools/erscheinung/heute.css (node tools/erscheinungsbild-modul.js). Profile (v898, v899) kommen als weitere Module dieser Form. */
const ERSCHEINUNGSBILD_HEUTE_PFAD = path.join(REPO, 'tools', 'erscheinung', 'erscheinungsbild-heute-modul.json');
/* Ab Werk (U2-ADR-473 W5a, 06.10.2026): das Profil „Salbei mit Glas“ (Produktentscheidung 06.10.2026). „heute“ bleibt ein tauschbares Profil.
   Ein anderes Ab-Werk-Bild ist genau diese eine Zeile: das Gerüst kennt keinen Profilnamen. */
const ERSCHEINUNGSBILD_AB_WERK_PFAD = path.join(REPO, 'tools', 'erscheinung', 'erscheinungsbild-dummy-modul.json');   // U-G 15.11.2026: Ab Werk das Aussehen des Dummys (vorher Salbei mit Glas, Profil bleibt)
// Gerüst-Schnitt S7: die dreizehn nativen Bereichs-Definitionen (Grundlage der ruhenden Bereiche, B12), erzeugt aus den 13 Bereichs-Templates
// (ein nicht öffentliches Werkzeug). Produktunabhängig: dieselbe Datei in jedem der vier Produkte.
const BEREICHE_NATIV_KATALOG_PFAD = path.join(REPO, 'tools', 'bereiche-nativ-katalog-modul.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
// S9 (22.09.2026): der Lebenslagen-Katalog (29 Lagen, seit T5 im Kern) — jetzt Region, dieselbe Bauart wie BEREICHE_NATIV_KATALOG_PFAD.
// Feld-Umzüge (16.12.2026): die Tabelle der Umzüge zwischen Bereichen, gemeinsam für jedes Rezept; die Pro-Bereiche in einem eigenen Modul nur für Pro.
const FELD_UMZUEGE_PFAD = path.join(REPO, 'tools', 'feld-umzuege-modul.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein
const FELD_UMZUEGE_PRO_PFAD = path.join(REPO, 'tools', 'feld-umzuege-pro-modul.json'); // zuschnitt-privat: nur der Produktbau der Pro-Rezepte liest diesen Pfad
// Hilfe-Themen (19.12.2026): welche Themen die Hilfe führt, gemeinsam für jedes Rezept; die Pro-Themen in einem eigenen Modul nur für Pro.
const HILFE_THEMEN_PFAD = path.join(REPO, 'tools', 'hilfe-themen-modul.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein
const HILFE_THEMEN_PRO_PFAD = path.join(REPO, 'tools', 'hilfe-themen-pro-modul.json'); // zuschnitt-privat: nur der Produktbau der Pro-Rezepte liest diesen Pfad
const LEBENSLAGEN_KATALOG_PFAD = path.join(REPO, 'tools', 'lebenslagen-katalog-modul.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)

// Schnitt-Nachtrag (17.09.2026, -40): dieselbe Atomaritätslücke wie oben, für situationen/
// wizards/logikModule — ohne diese vier Fixtures trägt WIZARD_BY_ID nur noch pvwiz/kiwiz (die
// beiden Ab-Werk-Sonderfälle), jeder Bereich mit Wizard-Bezug verliert seinen Startknopf.
// Alle vier an ALLEN VIER Produkten, empirisch verifiziert (-40, privat-de: 14 → 1 Abweichung).
const AB_WERK_FIXTURE_VERZEICHNIS = path.join(REPO, 'tests', 'fixtures');
const AB_WERK_FIXTURE_PFADE_4 = Object.freeze([
  'buergermodul-situationen-ab-werk.json', 'buergermodul-wizards-ab-werk.json',
].map((datei) => path.join(AB_WERK_FIXTURE_VERZEICHNIS, datei)));

// U2-ADR-435 (19.09.2026, „Angehörigen-Blätter sind Template, kein Gerüst"): die fünf früher
// hartkodierten Angehörigen-Blätter (bis ANG1 die Konstante `_ANG_SITUATIONEN`) als Rechtsraum-DE-Vorlage —
// in ALLEN vier Produkten (Rechtsraum DE, nicht Produktstufe: Privat UND Pro tragen sie), deutsch in den
// deutschen, englisch in den englischen (ANGEHOERIGEN_VORLAGE_PFAD_EN). Erzeugt aus einem Aufbau und je Sprache einer Textdatei: tools/angehoerigen-vorlagen/, Grundlinie eine eingefrorene Fixture, die drinnen bleibt.
const ANGEHOERIGEN_VORLAGE_PFAD_DE = path.join(REPO, 'tools', 'angehoerigen-vorlagen', 'vivodepot-angehoerigen-de.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
const ANGEHOERIGEN_VORLAGE_PFAD_EN = path.join(REPO, 'tools', 'angehoerigen-vorlagen', 'vivodepot-angehoerigen-en.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)

/* Pro ohne Vorlage (Entscheidung 17.09.2026, P1): der Bereichsersatz trägt die 54 Felder seit dem
   10.09.2026 selbst; die zusätzlich gebackene Vorlage verdoppelte die Sektionen, in pro-en unter
   anderen, englischen Kennungen. Die Vorlagen-Dateien bleiben Quelle der Erzeuger. */
/* Die vier Produkte. Seit S8 (U2-ADR-428) trägt auch jedes deutsche Produkt sein Sprachmodul (`sprachModulPfad: DE_MODUL_PFAD`) — das Gerüst trägt keinen
   Sprachsatz mehr, Deutsch ist ein Modul wie Englisch. */
const ZUGANG_RECHT_TEMPLATE_PFAD = path.join(AB_WERK_FIXTURE_VERZEICHNIS, 'zugang-zum-recht-beratungshilfe-logikmodul.json');
// Schema 87 (21.09.2026): der Erbschein-Vorbereitungsauszug ist wie der Zugang-Auszug ein Template im Rezept, kein Kern-Auszug mehr.
// Seit 04.10.2026 (Entscheidung der Geschäftsführung) tragen auch die Pro-Produkte beide ab Werk; Probe tests/pro-traegt-erbschein-zugang-ab-werk.test.js.
const ERBSCHEIN_TEMPLATE_PFAD = path.join(AB_WERK_FIXTURE_VERZEICHNIS, 'erbschein-vorbereitung-logikmodul.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
// IPS-Begleittext (U2-ADR-458): die festen Sätze des FHIR-IPS-Exports je Exportsprache — jedes Produkt trägt dasselbe Modul,
// die Exportsprache wählt die Bürgerin beim Export, unabhängig von der Produktsprache. In `modulPfade`, damit das Rezept
// (tools/kern-ausliefern.js, _rezeptBauen) es führt und Mess- und Auslieferweg dasselbe Produkt bauen.
// Pro trägt den Begleittext wieder (24.10.2026, Befund PRO-IPS-LEER): Pro bietet den IPS-Export nur an, wenn Gesundheit geweckt ist, und
// dann braucht er die Sätze. Der Begleittext bietet selbst nichts an; D4 ist nur für diese Datei zurückgenommen.
const IPS_BEGLEITTEXT_PFAD = path.join(REPO, 'tools', 'ips-begleittext-modul.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
// Amtliche Vorlagen ohne Hinweis auf aktive Inhalte (16.10.2026): in jedes Produkt, das Gerüst trägt keine.
const AMTLICHE_VORLAGEN_PFAD = path.join(REPO, 'tools', 'amtliche-vorlagen.json');
/* Prüfmodul FHIR-Dokumente (02.12.2026, Neuschnitt FHIR-Prüfer): Regeln, Profile und Fassungen der eingelesenen und ausgegebenen
   FHIR-Dokumente (IPS, EU-Labor, EU-Entlassbrief), gebaut von tools/ig-regelauszug-bauen.js. Jedes Produkt schaltet es ein; ein
   Produkt ohne dieses Modul prüft nicht und sagt „nicht geprüft“. */
const PRUEFMODUL_FHIR_DOKUMENTE_PFAD = path.join(REPO, 'tools', 'ig-regelauszug.json');
/* Prüfmodul Einheiten (13.12.2026): die UCUM-Tabelle unverändert, gebaut von tools/ucum-pruefmodul-bauen.js. Jedes Produkt
   schaltet es ein; ohne Modul sagt der Kern zu einer Einheit „nicht geprüft“. */
const PRUEFMODUL_EINHEITEN_PFAD = path.join(REPO, 'tools', 'ucum-einheiten-pruefmodul.json');
/* Format-Module ab Werk (05.12.2026, U2-ADR-530): die Messreihe eines Geräte-Exports (Region AB_WERK_FORMATMODUL_QUELLEN). Eine Liste
   für alle vier Produkte: Pro ist Privat plus Berufsmodule und trägt dieselben Format-Module (Entscheid Pro nach E2, 05.12.2026). */
// 09.12.2026: dazu die Ausgabe der Messwerte als HL7 FHIR R4 (Format-Modul mit Teil `ausgabe`); der Kern setzt sie nicht selbst zusammen.
/* Kern raus, Klasse 5 (19.12.2026): die Formate des Produkts und ihre Zuordnungstabellen (tools/format-module/, gezogen mit
   tools/format-module-aus-kern-ziehen.js). Alle vier Produkte tragen dieselben; ein Produkt ohne sie bietet kein Fachformat an. */
const FORMAT_EINTRAG_PFADE = Object.freeze(fs.readdirSync(path.join(REPO, 'tools', 'format-module')).filter((n) => n.endsWith('-modul.json')).sort()
  .map((n) => path.join(REPO, 'tools', 'format-module', n)));
/* Inhalts-Module ab Werk (22.12.2026, Entscheidung 19.12.2026): die Tabellen, die bis dahin im Kern standen (Region AB_WERK_INHALT_QUELLEN).
   Alle vier Produkte tragen dieselben. Die Module der Notfallkarte (tools/lib/notfall-karte-module.js) kommen in eine eigene Region. */
const INHALT_MODUL_PFADE = Object.freeze(['ausgabe-zwecke', 'bereich-ablauf', 'ereignis-achse', 'event-notices', 'erkennung-leitfelder', 'korb1-gruppen', 'lese-sichten', 'statuskarten',
  // Altbestand (22.12.2026): womit der Kern ältere Dateien und die der Vorgänger-App liest.
  'akzente-frueher', 'altbestand-stufen', 'b16-felder', 'b16-instrumente', 'b16-schritte', 'bereichsnamen-frueher', 'code-listen', 'dokumenttypen-frueher', 'fim-bezuege', 'format-schluessel-zuordnung', 'fruehere-felder', 'kennungs-zuordnung', 'pro-identitaet-frueher', 'situationsfelder-frueher', 'standards-seite', 'terminologie-begriffe',
  // Codes, die als ein anderer gelesen werden (23.12.2026).
  'rechtsraum-alias',
  // Intervals of the product in days (23.12.2026).
  'product-intervals',
  // Certificates of the publishers of the official templates; the core checks each one against its own anchor (23.12.2026).
  'official-template-certificates',
  'sprach-rahmen', 'institutions-arten',
  // What stands where on the flowing sheets of the PDF (drawFlowSheet).
  'sheet-answer', 'sheet-depot', 'sheet-document', 'sheet-emergency', 'sheet-situation', 'sheet-withdrawal',
  // What a screen reader is told about the parts of a PDF (PDF/UA-1, 2026-12-26).
  'output-structure',
  // Sheets to fill in by hand and where they are offered (2026-12-23).
  'hand-sheets',
  // What the dialog names per list when two versions of a file are merged (2026-12-25).
  'merge-view',
  // Questions on entries and the sheet for one conversation (2026-12-23).
  'question-sheet',
  // The card: key of the saved choice, texts, names of the files (2026-12-23).
  'card',
  // The view to read quickly: mode, texts, groups and their order (2026-12-23).
  'quick-view',
  // Intervals for the reminder to check a document, with their texts (2026-12-23).
  'document-reminders',
  // Arten von Einträgen mit Einzelangaben (23.12.2026).
  'entry-kinds',
  // Vorsorge (22.12.2026): Dokumente, Ablauf, Regeln und Texte.
  'vorsorge-ablauf', 'vorsorge-dokumente', 'vorsorge-regeln', 'vorsorge-texte',
  // Vertretung (23.12.2026): Grundlagen mit Umfang, Nachweise, Vorbelegung und Ablauf, Zeilenfilter.
  'acting-person', 'list-row-filters', 'representation-grounds', 'representation-proofs', 'representation-rules', 'row-references',
  // Names of situations and assistants that no module from outside may take (2026-12-24).
  'reserved-names', 'number-lengths', 'common-passwords', 'depot-tones']
  .map((n) => path.join(REPO, 'tools', 'inhalt-module', n + '-inhalt-modul.json')).concat(require('./notfall-karte-module.js').NOTFALL_KARTE_PFADE));
const FORMATMODUL_PFADE = Object.freeze([path.join(REPO, 'tools', 'geraete-apple-health-modul.json'), path.join(REPO, 'tools', 'fhir-messwerte-ausgabe-modul.json')]); // zuschnitt-privat: nur der Produktbau liest diese Pfade; öffentlich tritt für das Apple-Health-Modul das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
/* Prüfmodul Studio-Ausgaben (07.12.2026): Kernregeln aus hl7.fhir.r4.core für Questionnaire, QuestionnaireResponse,
   CodeSystem und Bundle collection, Ressourcen ohne erklärtes Profil (die Ausgaben des Studios, die der Kern als Anfrage und Antwort liest).
   Gebaut von tools/ig-regelauszug-bauen.js (--ohne-profil). Das Studio übernimmt die Prüfmodule des Kern-Produkts. */
const PRUEFMODUL_STUDIO_AUSGABEN_PFAD = path.join(REPO, 'tools', 'pruefmodul-studio-ausgaben.json');
/* Die Originale der Gesundheit (23.12.2026): Laborbefund, Laborbericht nach MyHealth@EU, Entlassbrief und Patientenkurzakte als Dokumenttypen aus
   einem Prüfmodul der Art dokumenttyp@1. Es steht vor jedem anderen Modul dieser Art, der erste Eintrag eines Typs oder Pakets gilt. Ohne ein Modul
   dieser Art wird kein Produkt gebaut. Probe: tests/original-types-from-module.test.js. */
const ORIGINALE_GESUNDHEIT_PFAD = path.join(REPO, 'tools', 'originale-gesundheit-dokumenttyp-modul.json');
/* ePI-Packungsbeilage (17.12.2026): die elektronische Packungsbeilage (EU ePI 1.0.0, FHIR R5) als Dokumenttyp aus einem Prüfmodul der Art
   dokumenttyp@1, dazu ihre Beschriftung je Sprache als Textmodul. Jedes Produkt schaltet beides ein; eine weitere Sprache ist ein
   weiteres Textmodul. Probe: tests/epi-packungsbeilage-modul.test.js. */
const EPI_PACKUNGSBEILAGE_PFADE = Object.freeze([path.join(REPO, 'tools', 'epi-packungsbeilage-dokumenttyp-modul.json')].concat(['de', 'en'].map((sp) => path.join(REPO, 'tools', 'epi-packungsbeilage-textsatz-' + sp + '-modul.json'))));
/* Die Beschriftungen eines Format-Moduls in weiteren Sprachen (14.12.2026): je Format und Sprache ein Textmodul (modulTyp
   rechtsraumTextsatz, Feld formatModul), das das Rezept mit dem Format-Modul einschaltet, wie die Texte eines Rechtsraums. Das label im
   Modul bleibt der Rückfall; die gemeinsamen Sprachmodule tragen keine Beschriftung eines Format-Moduls. Eine weitere Sprache ist damit
   ein weiteres Textmodul. */
const FORMATMODUL_TEXTSATZ_PFADE = Object.freeze(['geraete-apple-health', 'fhir-messwerte-ausgabe'].flatMap((m) => ['de', 'en'].map((sp) => path.join(REPO, 'tools', m + '-textsatz-' + sp + '-modul.json')))); // zuschnitt-privat: nur der Produktbau
/* Pro trägt eigene Situationen (U2-ADR-243 Teil 2, entschieden 02.10.2026): Vertretung, Übergabe, Einarbeitung, Nachfolge,
   je Sprache eine Datei. Die zehn privaten Situationen (AB_WERK_FIXTURE_PFADE_4[0]) stehen in Pro nicht mehr im Angebot; Einträge
   einer älteren Pro-Datei darin gehen nicht verloren (eine nicht öffentliche Probe). */
const PRO_SITUATIONEN_PFAD_DE = path.join(REPO, 'tools', 'templates', 'vivodepot-pro-situationen-de.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
const PRO_SITUATIONEN_PFAD_EN = path.join(REPO, 'tools', 'templates', 'vivodepot-pro-situationen-en.json'); // zuschnitt-privat: nur der Produktbau liest diesen Pfad; öffentlich tritt das erfundene Gegenstück ein (tools/lib/vorlage-aufloesen.js)
/* Kachel-Schnitt (02.10.2026): Pro trägt weder den Lebenslagen-Katalog (und damit die Anlass-Kacheln ohne eigene Situation, die
   darin stehen) noch die privaten Assistenten (gebwiz, pflwiz, heirwiz, umzwiz; anamwiz seit C14, 07.11.2026, gestrichen); pvwiz/kiwiz kommen aus dem
   Dokumentmodul und bleiben. Werte, die eine ältere Pro-Datei darüber schon trägt, liegen in Bereichen und Situationen und bleiben
   über die ruhenden Bereiche und Situationen lesbar (eine nicht öffentliche Probe). */
/* Notar in Pro RUHT (Nachtrag U2-ADR-427, Entscheidung der Geschäftsführung 07.10.2026): das Notariatsmodul (Kanzleivertretung)
   kommt für den Erstverkauf nicht ab Werk in pro-de/pro-en; es kehrt mit der Berufsmodul-Wahl beim Kauf zurück (ADR 489). Die
   Moduldateien bleiben im Bestand (PRO_NOTAR_TEMPLATE_PFAD_DE/EN oben). Das Verbot steht im DoD-Werkzeug (TEMPLATES_VERBOTEN_JE_SLUG). */
/* App-Angaben (22.12.2026): Name, Farben, Icons und Beschreibung der installierten Anwendung (Home-Bildschirm, Browser-Tab,
   Web-Manifest), modulTyp appAngaben. Markenteil und Sprachteil sind zwei Module; jedes Produkt trägt beide, angehängt an
   modulPfade. Eine andere Marke oder Sprache tauscht die Datei. Ohne sie bricht der Produktbau ab. */
const APP_ANGABEN_PFADE = Object.freeze(require('./app-angaben.js').APP_ANGABEN_DATEIEN.map((d) => path.join(REPO, 'tools', d)));
/* Grundstil (23.12.2026): der Text der Stilelemente design-system und schutz-stil, gemeinsam für jedes Rezept (tools/grundstil-modul.js). */
const GRUNDSTIL_PFAD = path.join(REPO, 'tools', 'erscheinung', 'grundstil', 'grundstil-modul.json');
const PRODUKTE_ALLE = Object.freeze([
  Object.freeze({ slug: 'privat-de', sprache: 'de', sprachModulPfad: DE_MODUL_PFAD, erscheinungsbildModulPfad: ERSCHEINUNGSBILD_AB_WERK_PFAD, proModulPfad: null, bereichsErsatzPfad: null, vorlagenPfad: null, bereicheBekanntPfad: BEREICHE_BEKANNT_PRODUKT, bereicheBenennenPfad: BEREICHE_BENENNEN_PRODUKT, modulPfade: BEREICH_TEMPLATE_PFADE_PRIVAT_13.concat(DOKUMENT_MODUL_PFADE_4, [DOKUMENTE_DE_PFAD, KI_KORPUS_PFAD, RECHTSRAUM_DE_PFAD], RECHTSRAUM_TEXTSATZ_DE_PFADE, RECHTSRAUM_BAUPLAN_PFADE, STANDARD_VORLAGEN_PFADE_4, [BEREICHE_NATIV_KATALOG_PFAD, BEDINGUNGSKATALOG_PFAD, LEBENSLAGEN_KATALOG_PFAD, FELD_UMZUEGE_PFAD, HILFE_THEMEN_PFAD], AB_WERK_FIXTURE_PFADE_4, [IPS_BEGLEITTEXT_PFAD], [PRUEFMODUL_FHIR_DOKUMENTE_PFAD, PRUEFMODUL_STUDIO_AUSGABEN_PFAD, PRUEFMODUL_EINHEITEN_PFAD, ORIGINALE_GESUNDHEIT_PFAD], EPI_PACKUNGSBEILAGE_PFADE, INHALT_MODUL_PFADE, FORMATMODUL_PFADE, FORMAT_EINTRAG_PFADE, FORMATMODUL_TEXTSATZ_PFADE, [AMTLICHE_VORLAGEN_PFAD], [ANGEHOERIGEN_VORLAGE_PFAD_DE], [SPRACHANGEBOT_EN_PFAD]), templatePfade: Object.freeze([ZUGANG_RECHT_TEMPLATE_PFAD, ERBSCHEIN_TEMPLATE_PFAD]), markePfad: MARKE_VIVODEPOT_PFAD }),
  Object.freeze({ slug: 'privat-en', sprache: 'en', sprachModulPfad: EN_MODUL_PFAD, erscheinungsbildModulPfad: ERSCHEINUNGSBILD_AB_WERK_PFAD, proModulPfad: null, bereichsErsatzPfad: null, vorlagenPfad: null, bereicheBekanntPfad: BEREICHE_BEKANNT_PRODUKT, bereicheBenennenPfad: BEREICHE_BENENNEN_PRODUKT, modulPfade: BEREICH_TEMPLATE_PFADE_PRIVAT_13.concat(DOKUMENT_MODUL_PFADE_4, [DOKUMENTE_DE_PFAD, KI_KORPUS_PFAD, RECHTSRAUM_DE_PFAD], RECHTSRAUM_TEXTSATZ_DE_PFADE, RECHTSRAUM_BAUPLAN_PFADE, STANDARD_VORLAGEN_PFADE_4, [BEREICHE_NATIV_KATALOG_PFAD, BEDINGUNGSKATALOG_PFAD, LEBENSLAGEN_KATALOG_PFAD, FELD_UMZUEGE_PFAD, HILFE_THEMEN_PFAD], AB_WERK_FIXTURE_PFADE_4, [IPS_BEGLEITTEXT_PFAD], [PRUEFMODUL_FHIR_DOKUMENTE_PFAD, PRUEFMODUL_STUDIO_AUSGABEN_PFAD, PRUEFMODUL_EINHEITEN_PFAD, ORIGINALE_GESUNDHEIT_PFAD], EPI_PACKUNGSBEILAGE_PFADE, INHALT_MODUL_PFADE, FORMATMODUL_PFADE, FORMAT_EINTRAG_PFADE, FORMATMODUL_TEXTSATZ_PFADE, [AMTLICHE_VORLAGEN_PFAD], [ANGEHOERIGEN_VORLAGE_PFAD_EN]), templatePfade: Object.freeze([ZUGANG_RECHT_TEMPLATE_PFAD, ERBSCHEIN_TEMPLATE_PFAD]), markePfad: MARKE_VIVODEPOT_PFAD }),
  Object.freeze({ slug: 'pro-de', sprache: 'de', sprachModulPfad: DE_PRO_MODUL_PFAD, erscheinungsbildModulPfad: ERSCHEINUNGSBILD_AB_WERK_PFAD, proModulPfad: PRO_MODUL_PFAD, bereichsErsatzPfad: null, vorlagenPfad: null, bereicheBekanntPfad: BEREICHE_BEKANNT_PRODUKT, bereicheBenennenPfad: BEREICHE_BENENNEN_PRODUKT, modulPfade: BEREICH_TEMPLATE_PFADE_PRO_6.concat([BEREICH_TEMPLATE_PFAD_IDENTITY_PRO], [PRO_DOKUMENTE_FESTLEGUNGEN_PFAD], [RECHTSRAUM_DE_PFAD], RECHTSRAUM_TEXTSATZ_DE_PFADE, [BEREICHE_NATIV_KATALOG_PFAD, BEDINGUNGSKATALOG_PFAD, FELD_UMZUEGE_PFAD, FELD_UMZUEGE_PRO_PFAD, HILFE_THEMEN_PFAD, HILFE_THEMEN_PRO_PFAD], [PRO_SITUATIONEN_PFAD_DE], [IPS_BEGLEITTEXT_PFAD], [PRUEFMODUL_FHIR_DOKUMENTE_PFAD, PRUEFMODUL_STUDIO_AUSGABEN_PFAD, PRUEFMODUL_EINHEITEN_PFAD, ORIGINALE_GESUNDHEIT_PFAD], EPI_PACKUNGSBEILAGE_PFADE, INHALT_MODUL_PFADE, FORMATMODUL_PFADE, FORMAT_EINTRAG_PFADE, FORMATMODUL_TEXTSATZ_PFADE, [SPRACHANGEBOT_EN_PRO_PFAD]), templatePfade: Object.freeze([ZUGANG_RECHT_TEMPLATE_PFAD, ERBSCHEIN_TEMPLATE_PFAD, ...PRO_AUSZUG_PFADE_DE, ...PRO_E2_VORLAGE_PFADE_DE]), markePfad: MARKE_VIVODEPOT_PFAD }),
  Object.freeze({ slug: 'pro-en', sprache: 'en', sprachModulPfad: EN_PRO_MODUL_PFAD, erscheinungsbildModulPfad: ERSCHEINUNGSBILD_AB_WERK_PFAD, proModulPfad: PRO_MODUL_PFAD_EN, bereichsErsatzPfad: null, vorlagenPfad: null, bereicheBekanntPfad: BEREICHE_BEKANNT_PRODUKT, bereicheBenennenPfad: BEREICHE_BENENNEN_PRODUKT, modulPfade: BEREICH_TEMPLATE_PFADE_PRO_6.concat([BEREICH_TEMPLATE_PFAD_IDENTITY_PRO], [PRO_DOKUMENTE_FESTLEGUNGEN_PFAD], [RECHTSRAUM_DE_PFAD], RECHTSRAUM_TEXTSATZ_DE_PFADE, [BEREICHE_NATIV_KATALOG_PFAD, BEDINGUNGSKATALOG_PFAD, FELD_UMZUEGE_PFAD, FELD_UMZUEGE_PRO_PFAD, HILFE_THEMEN_PFAD, HILFE_THEMEN_PRO_PFAD], [PRO_SITUATIONEN_PFAD_EN], [IPS_BEGLEITTEXT_PFAD], [PRUEFMODUL_FHIR_DOKUMENTE_PFAD, PRUEFMODUL_STUDIO_AUSGABEN_PFAD, PRUEFMODUL_EINHEITEN_PFAD, ORIGINALE_GESUNDHEIT_PFAD], EPI_PACKUNGSBEILAGE_PFADE, INHALT_MODUL_PFADE, FORMATMODUL_PFADE, FORMAT_EINTRAG_PFADE, FORMATMODUL_TEXTSATZ_PFADE), templatePfade: Object.freeze([ZUGANG_RECHT_TEMPLATE_PFAD, ERBSCHEIN_TEMPLATE_PFAD, ...PRO_AUSZUG_PFADE_EN, ...PRO_E2_VORLAGE_PFADE_EN]), markePfad: MARKE_VIVODEPOT_PFAD }),
].map((p) => Object.freeze({ ...p, modulPfade: (p.modulPfade || []).concat(APP_ANGABEN_PFADE, [GRUNDSTIL_PFAD]) })));
/* Im öffentlichen Zuschnitt fehlen die Vorlagen der zweiten Schicht (Pro und andere) und haben kein erfundenes Gegenstück: dort besteht PRODUKTE nur aus den Produkten, die
   sich bauen lassen. Jeder Aufrufer, der alle Produkte durchläuft (der Bauweg, die E2E-Vorbereitung, die Gates), sieht damit die baubaren und bricht nicht an einem
   Produkt, das es dort nicht gibt. Im Kanon bleibt es bei allen vier: fehlt dort eine Vorlage, wirft vorlageAufloesen beim Gebrauch (kein stilles Weglassen, tools/lib/vorlage-aufloesen.js). */
const PRODUKTE = require('./wurzel-kopfzeile.js').wurzelIstOeffentlich(REPO)
  ? Object.freeze(PRODUKTE_ALLE.filter((p) => {
    try { modulDateienFuer(p); return true; } catch (e) { if (e && e.code === 'VORLAGE_NICHT_OEFFENTLICH') return false; throw e; }
  }))
  : PRODUKTE_ALLE;

/* Die unsignierten Moduldateien, die ein Produkt eingebacken bekommt — EINE Stelle statt einer
   Liste je Aufrufer. Die bekannten Vivodepot-Bereiche (`bereicheBekanntPfad`) trägt jedes Produkt.
   `modulPfade` (17.09.2026, Schnitt-Vorbereitung): mehrere modulTyp:'bereich'-Dateien nebeneinander,
   s. Kommentar an BEREICH_TEMPLATE_PFADE_PRIVAT_13 oben.

   `opts.bereichTemplateVerzeichnis` (18.09.2026) — EIN Parameter, EIN Vorgabewert: fehlt er, kommt
   genau der heutige Pfad heraus (Probe dafür: tests/vd-privat-struktur-bundle-erzeugen.test.js /
   tests/inline-texte-ratsche.test.js prüfen ihn indirekt über --gate; s. auch die eigene Probe
   unten). Gesetzt, biegt er NUR die Bereichs-Template-Pfade auf ein anderes Verzeichnis um (gleicher
   Dateiname, anderer Ordner) — Dokumentmodule, AB_WERK-Fixtures und Sprachmodul bleiben unberührt.
   Für Meßwerkzeuge, die eine Pflanzung gegen eine Wegwerf-Kopie der Bereichs-Templates fahren
   wollen, statt den Arbeitsbaum oder den Kern-Rohtext anzufassen — kein bestehender Aufrufer
   (feldregister-bauen.js, register-ausliefern.js, die echten Konfektionierer) übergibt `opts`.

   `opts.abWerkFixtureVerzeichnis` (18.09.2026) — dasselbe Muster ein zweites Mal angewandt, nicht
   neu erfunden: die reinen nativen Wizards (`gebwiz`, `pflwiz`, `heirwiz`, `umzwiz`; `anamwiz`
   seit C14, 07.11.2026, gestrichen) kommen seit dem Schnitt über `AB_WERK_WIZARD_QUELLEN` aus
   `tests/fixtures/buergermodul-wizards-ab-werk.json`, nicht mehr aus einem Kern-Rohtext-Literal
   (gemessen: kein `"gebwiz":{` mehr in vivodepot.html). Biegt NUR die beiden AB_WERK-Fixture-Pfade
   um (`buergermodul-situationen-ab-werk.json`/`buergermodul-wizards-ab-werk.json`) — der Rest von
   `tests/fixtures/` (132 weitere, fachfremde Dateien) bleibt unberührt, weil `modulDateienFuer`
   nur Pfade umbiegt, die ohnehin schon in `basis` stehen.

   `opts.textsatzDeModulPfad` (S8, 21.09.2026) — dasselbe Muster ein drittes Mal: biegt NUR den Pfad des deutschen Sprachmoduls auf eine Kopie um. Seit S8
   steht der deutsche Satz nicht mehr im Kern, sondern in `tools/textsatz-de-modul.json`; wer eine Textänderung gegen eine Wegwerf-Kopie pflanzen will
   (ein nicht öffentliches Werkzeug), mutiert diese Kopie, nicht die geteilte Datei im Arbeitsbaum. */
function modulDateienFuer(p, opts) {
  /* Das Studio (19.12.2026): seine Oberflächentexte liest es zur Laufzeit aus den Modulen ab Werk; welche Dateien das sind, sagt
     die Signatur der Module (tools/build-studio-textsatz.js, istStudioTextsatz), nicht eine Liste hier. */
  if (p === 'studio') return require('../build-studio-textsatz.js').studioModulDateien();
  const basis = [p.sprachModulPfad, p.erscheinungsbildModulPfad, p.bereichsErsatzPfad, p.vorlagenPfad, p.proModulPfad, p.bereicheBekanntPfad, p.bereicheBenennenPfad, p.markePfad, ...(p.modulPfade || []), ...(p.templatePfade || [])].filter(Boolean);
  const bereichsUeberschreibung = opts && opts.bereichTemplateVerzeichnis;
  const fixtureUeberschreibung = opts && opts.abWerkFixtureVerzeichnis;
  const standardVorlagenUeberschreibung = opts && opts.standardVorlagenVerzeichnis;   // Gerüst-Schnitt S4: die Zeremonie misst ihre Wegwerf-Kopie
  const textsatzDeUeberschreibung = opts && opts.textsatzDeModulPfad;   // S8: der deutsche Satz ist ein Modul; die Positivkontrolle der Bestandserhebung mutiert eine Kopie
  // Fehlt eine Vorlage der zweiten Schicht, greift im öffentlichen Zuschnitt ihr erfundenes Gegenstück, im Kanon wirft es (tools/lib/vorlage-aufloesen.js).
  const aufloesen = (pfad) => vorlageAufloesen(REPO, pfad);
  const einzeln = (pfad) => {
    if (bereichsUeberschreibung && path.dirname(pfad) === BEREICH_TEMPLATE_VERZEICHNIS) {
      return path.join(bereichsUeberschreibung, path.basename(pfad));
    }
    if (fixtureUeberschreibung && AB_WERK_FIXTURE_PFADE_4.includes(pfad)) {   // nur die AB_WERK-Fixtures selbst, nicht jede Datei im Verzeichnis (das Zugangs-Template liegt dort auch)
      return path.join(fixtureUeberschreibung, path.basename(pfad));
    }
    if (standardVorlagenUeberschreibung && STANDARD_VORLAGEN_PFADE_4.includes(pfad)) {
      return path.join(standardVorlagenUeberschreibung, path.basename(pfad));
    }
    if (textsatzDeUeberschreibung && pfad === DE_MODUL_PFAD) return textsatzDeUeberschreibung;
    return aufloesen(pfad);
  };
  /* Die Bereichsvorlagen von Privat gehen als Liste: öffentlich steht an ihrer Stelle eine Sammeldatei. Das gilt auch, wenn der Aufrufer
     einen anderen Pfad umlenkt; nur ein eigener Ordner für die Bereichsvorlagen selbst geht vor. */
  const sammel = new Set(BEREICH_TEMPLATE_PFADE_PRIVAT_13);
  const bereiche = basis.filter((pfad) => sammel.has(pfad));
  if (bereichsUeberschreibung || bereiche.length !== sammel.size) return basis.map(einzeln);
  const ersatz = sammelAufloesen(REPO, bereiche);
  return basis.flatMap((pfad) => (!sammel.has(pfad) ? [einzeln(pfad)] : ersatz.length === bereiche.length ? [pfad] : pfad === bereiche[0] ? ersatz : []));
}

/* Was ein Rezept über die Zusammensetzung hinaus trägt (15.09.2026, „Produkt als signiertes
   Rezept"): Zugangsart, Odoo-Produktvorlage, Anzeigename. Bis heute stand das nur im Worker-Code
   des Gateways; seit die Rezepte als `rezepte/<slug>.json` auf die Ablage gehen
   (tools/kern-ausliefern.js), steht es hier neben der Zusammensetzung. Werte wortgleich aus dem
   Gateway übernommen (dort `tests/fixtures/rezepte/`). Zugangsart und Odoo-ID sind
   sicherheitsrelevant: `frei` liefert ohne Nachweis, `verkauft` nur nach bezahlter Rechnung mit
   genau dieser Produktvorlage. */
const REZEPT_KOEPFE = Object.freeze({
  'privat-de': Object.freeze({ zugangsart: 'frei', odooProduktVorlageId: null, anzeigename: Object.freeze({ de: 'VD Privat — Deutsch', en: 'VD Privat — German' }) }),
  'privat-en': Object.freeze({ zugangsart: 'frei', odooProduktVorlageId: null, anzeigename: Object.freeze({ de: 'VD Privat — Englisch', en: 'VD Privat — English' }) }),
  'pro-de': Object.freeze({ zugangsart: 'verkauft', odooProduktVorlageId: 51, anzeigename: Object.freeze({ de: 'VD Pro — Deutsch', en: 'VD Pro — German' }) }),
  'pro-en': Object.freeze({ zugangsart: 'verkauft', odooProduktVorlageId: 52, anzeigename: Object.freeze({ de: 'VD Pro — Englisch', en: 'VD Pro — English' }) }),
});

/* PRODUKT-ZUSCHNITTE: Pro mit einem Berufsmodul ab Werk (U2-ADR-489, Pro-Konzept C2 vom 06.10.2026, gebaut 12.10.2026)
   Die Kundin wählt ihr Berufsmodul beim Kauf; geliefert wird ein Pro, das dieses Modul im Rezept trägt. Ein Zuschnitt ist
   KEIN fünftes Grundprodukt: `PRODUKTE` bleibt bei vier, und alles, was über `PRODUKTE` läuft, bleibt, wie es ist. Ein
   Zuschnitt ist ein Pro-Grundprodukt plus die zwei Dateien eines Berufsmoduls (Bereich und Auszug) in seiner Modulliste.
   KENNUNG: <produkt>-<sprache>-<zuschnitt>, z. B. pro-de-kanzlei. Der Zuschnitt nennt den Beruf, nie ein Land (den
   Rechtsraum trägt das Modul selbst). Form wie ein DNS-Name: a–z, 0–9, Bindestrich, höchstens 63 Zeichen, kein Bindestrich
   am Rand (mit dem Download-Dienst abgestimmt).
   WELCHE BERUFE ES GIBT, steht nicht hier, sondern im Verzeichnis tools/berufsmodule/: jedes Berufsmodul, das dort mit beiden
   Teilen in einer Sprache liegt, ergibt den Zuschnitt dieser Sprache. Ein neues Berufsmodul braucht hier keine Zeile.
   NICHT IN DER GEMEINSAMEN ABDRUCK-LISTE: die Abdrücke der Berufsmodule stehen NICHT in REZEPT_FINGERABDRUECKE_KERN
   (ein nicht öffentliches Werkzeug liest allein PRODUKTE). Diese Liste gilt im Kern für jedes Produkt; stünde ein
   Berufsmodul darin, gälte es als Datei in einem gewöhnlichen Pro oder Privat als ab Werk, und die Selbst-Einlass-Sperre
   ließe das gekaufte Modul ohne Kauf durch (gemessen 12.10.2026: eine nicht öffentliche Probe wurde rot). Ein Zuschnitt
   erkennt sein Modul über die eigene Saat des Produkts. */
const BERUFSMODUL_VERZEICHNIS = path.join(REPO, 'tools', 'berufsmodule'); // zuschnitt-privat: öffentlich fehlt der Ordner, berufsmoduleImBestand gibt dann keine Zuschnitte
const BERUFSMODUL_TEILE = Object.freeze(['bereich', 'logikmodul']);
const ZUSCHNITT_KENNUNG = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const berufsmodulPfad = (beruf, teil, sprache, verzeichnis = BERUFSMODUL_VERZEICHNIS) => path.join(verzeichnis, 'vivodepot-pro-' + beruf + '-' + teil + '-' + sprache + '.json');
function berufsmoduleImBestand(verzeichnis = BERUFSMODUL_VERZEICHNIS) {
  const berufe = new Set();
  // Eine Teilkopie des Repos ohne dieses Verzeichnis (manche Proben bauen eine) hat schlicht keine Zuschnitte.
  if (!fs.existsSync(verzeichnis)) return [];
  for (const n of fs.readdirSync(verzeichnis).sort()) {
    const m = /^vivodepot-pro-([a-z0-9]+(?:-[a-z0-9]+)*)-(?:bereich|logikmodul)-[a-z]{2}\.json$/.exec(n);
    if (m) berufe.add(m[1]);
  }
  return [...berufe].sort();
}
function zuschnitteAus(verzeichnis = BERUFSMODUL_VERZEICHNIS) {
  return berufsmoduleImBestand(verzeichnis).flatMap((beruf) => PRODUKTE.filter((p) => p.proModulPfad).map((basis) => {
    const teile = BERUFSMODUL_TEILE.map((teil) => berufsmodulPfad(beruf, teil, basis.sprache, verzeichnis));
    if (!teile.every((t) => fs.existsSync(t))) return null;   // das Berufsmodul gibt es in dieser Sprache nicht ganz: kein Zuschnitt
    const slug = basis.slug + '-' + beruf;
    if (!ZUSCHNITT_KENNUNG.test(slug)) throw new Error('Zuschnitt „' + slug + '“: die Kennung hat nicht die Form eines DNS-Namens (a–z, 0–9, Bindestrich, höchstens 63 Zeichen).');
    return Object.freeze(Object.assign({}, basis, { slug, basis: basis.slug, zuschnitt: beruf,
      berufsmodulPfade: Object.freeze(teile), modulPfade: Object.freeze([...(basis.modulPfade || []), ...teile]) }));
  })).filter(Boolean);
}
const PRODUKT_ZUSCHNITTE = Object.freeze(zuschnitteAus());
/* Der Rezeptkopf eines Zuschnitts: Zugangsart wie das Grundprodukt. Die Odoo-Produktvorlage ist je Berufsmodul ein EIGENER
   Artikel (im Klon gemessen, 12.10.2026: Artikel tragen, Varianten nicht). Die Nummer vergibt Odoo; sie wird hier
   eingetragen, sobald der Artikel angelegt ist. Ohne Eintrag gibt es für einen Zuschnitt KEINEN Rezeptkopf, und die Auslieferung
   kann ihn nicht als verkäuflich aufs Regal legen: lieber kein Rezept als eines mit der Nummer eines anderen Artikels. */
/* Eingetragen 12.10.2026: die vier Artikel stehen in der Shop-Instanz, unveröffentlicht (gemeldet vom Shop-Strang, dort
   am Artikelstamm gelesen; Artikelreferenz vd-<kennung>). Die Nummer sagt, zu welchem Artikel ein Rezept gehört. Der
   Download-Dienst entscheidet heute an der Kennung in der Kauf-Adresse, die am Artikel steht, nicht an dieser Nummer; sein
   älterer Weg über die Zahlungsprüfung liest sie. Eine vertauschte Zeile ist darum in beiden Fällen ein Fehler. Dieselbe Zuordnung steht ein zweites Mal in tools/zuschnitt-artikel-beleg.json; wer hier eine
   Zeile ändert, ändert sie dort, und die Probe [Pro·Zuschnitt·Artikel-Beleg] hält beide gegeneinander. */
const ZUSCHNITT_ODOO_PRODUKT_VORLAGE = Object.freeze({
  'pro-de-steuerberatung': 47,
  'pro-de-kanzlei': 48,
  'pro-en-steuerberatung': 49,
  'pro-en-kanzlei': 50,
});
/* Der Beleg zur Tabelle oben: dieselbe Zuordnung ein zweites Mal, mit der Artikelreferenz des Shops (vd-<kennung>), in
   tools/zuschnitt-artikel-beleg.json. Eine vertauschte oder nur an einer Stelle geänderte Zeile fällt damit auf. Liefert die
   Abweichungen als Sätze; leer heißt: Tabelle und Beleg sagen dasselbe. Ob der Beleg selbst gegen den Shop gehalten wurde,
   sagt sein Feld `abgleich`. */
const ZUSCHNITT_ARTIKEL_BELEG_PFAD = path.join(__dirname, '..', 'zuschnitt-artikel-beleg.json');
function zuschnittArtikelBelegLesen(pfad = ZUSCHNITT_ARTIKEL_BELEG_PFAD) { return JSON.parse(fs.readFileSync(pfad, 'utf8')); }
/* Alle verkauften Artikel mit ihrer Artikelnummer: die Grundprodukte mit Zugangsart „verkauft“ (REZEPT_KOEPFE) und die Zuschnitte.
   Seit 17.10.2026 steht auch das Basis-Pro je Sprache als eigener Artikel im Shop (51, 52; die früheren 36/37 tragen nur noch
   Testbestellungen). Der Beleg hält jede dieser Zeilen; eine Grundprodukt-Zeile, die nur an einer Stelle geändert wird, fällt auf. */
function verkaufteArtikelTabelle(koepfe = REZEPT_KOEPFE, zuschnitte = ZUSCHNITT_ODOO_PRODUKT_VORLAGE) {
  const aus = {};
  for (const [slug, k] of Object.entries(koepfe)) if (k.zugangsart === 'verkauft' && Number.isInteger(k.odooProduktVorlageId)) aus[slug] = k.odooProduktVorlageId;
  return Object.assign(aus, zuschnitte);
}
function zuschnittArtikelAbweichungen(tabelle = verkaufteArtikelTabelle(), beleg = zuschnittArtikelBelegLesen()) {
  const funde = [];
  const zeilen = Array.isArray(beleg && beleg.artikel) ? beleg.artikel : [];
  const jeKennung = new Map();
  for (const z of zeilen) {
    if (!z || typeof z.kennung !== 'string') { funde.push('Beleg: eine Zeile ohne Kennung'); continue; }
    if (jeKennung.has(z.kennung)) funde.push('Beleg: ' + z.kennung + ' steht zweimal');
    jeKennung.set(z.kennung, z);
    if (z.artikelreferenz !== 'vd-' + z.kennung) funde.push('Beleg: ' + z.kennung + ' trägt die Artikelreferenz „' + z.artikelreferenz + '“, erwartet vd-' + z.kennung);
    if (!Number.isInteger(z.odooProduktVorlageId)) funde.push('Beleg: ' + z.kennung + ' ohne ganze Artikelnummer');
  }
  const nummern = zeilen.map((z) => z && z.odooProduktVorlageId);
  if (new Set(nummern).size !== nummern.length) funde.push('Beleg: eine Artikelnummer steht bei zwei Kennungen');
  for (const [kennung, nummer] of Object.entries(tabelle)) {
    const z = jeKennung.get(kennung);
    if (!z) { funde.push(kennung + ': in der Tabelle, nicht im Beleg'); continue; }
    if (z.odooProduktVorlageId !== nummer) funde.push(kennung + ': Tabelle sagt ' + nummer + ', Beleg sagt ' + z.odooProduktVorlageId);
  }
  for (const kennung of jeKennung.keys()) if (!(kennung in tabelle)) funde.push(kennung + ': im Beleg, nicht in der Tabelle');
  return funde;
}
const ZUSCHNITT_ANZEIGENAME = Object.freeze({
  kanzlei: Object.freeze({ de: 'Kanzlei', en: 'Law firm' }),
  steuerberatung: Object.freeze({ de: 'Steuerberatung', en: 'Tax advisory' }),
});
function zuschnittRezeptKopf(z, odooVorlagen = ZUSCHNITT_ODOO_PRODUKT_VORLAGE) {
  const basis = REZEPT_KOEPFE[z.basis];
  const odoo = odooVorlagen[z.slug];
  if (!basis || !Number.isInteger(odoo)) return null;
  const name = ZUSCHNITT_ANZEIGENAME[z.zuschnitt] || { de: z.zuschnitt, en: z.zuschnitt };
  return Object.freeze({ zugangsart: basis.zugangsart, odooProduktVorlageId: odoo,
    anzeigename: Object.freeze({ de: basis.anzeigename.de + ' · ' + name.de, en: basis.anzeigename.en + ' · ' + name.en }) });
}

/* Was die Auslieferung aufs Regal legt: die vier Grundprodukte und jeder Zuschnitt, der einen Rezeptkopf HAT (also seine
   eigene Artikelnummer). Ohne eingetragene Nummern sind das genau die vier Grundprodukte; die Nummern nachzutragen ist eine
   reine Datenzeile in ZUSCHNITT_ODOO_PRODUKT_VORLAGE. Kern-Ausliefern, Rezepte-Signieren und Ablage-Prüfen lesen von hier.
   Dazu kommt die Zurückhaltung unten: ohne abgeglichenen Beleg bleiben es die vier Grundprodukte. */
/* Ein Zuschnitt geht erst hinaus, wenn seine Artikelnummer gegen den Shop gehalten wurde (12.10.2026). Bis dahin ist der
   Beleg eine Abschrift derselben Hand, die die Tabelle geschrieben hat. Liefert den Grund als Satz, oder null, wenn nichts
   zurückgehalten wird. Ein nicht lesbarer Beleg hält zurück. */
const BELEG_TAG = /^\d{4}-\d{2}-\d{2}$/;
function zuschnittZurueckhaltung(odooVorlagen = ZUSCHNITT_ODOO_PRODUKT_VORLAGE, beleg) {
  if (!PRODUKT_ZUSCHNITTE.some((z) => zuschnittRezeptKopf(z, odooVorlagen))) return null;   // kein Zuschnitt mit Artikelnummer: nichts zurückzuhalten
  let b = beleg;
  if (b === undefined) { try { b = zuschnittArtikelBelegLesen(); } catch (e) { return 'Die Zuschnitte gehen nicht hinaus: der Beleg der Artikelnummern ist nicht lesbar.'; } }
  const tag = b && b.abgleich;
  const zeit = (typeof tag === 'string' && BELEG_TAG.test(tag)) ? Date.parse(tag + 'T00:00:00Z') : NaN;
  if (Number.isNaN(zeit) || new Date(zeit).toISOString().slice(0, 10) !== tag) {   // auch der 30. Februar ist kein Datum
    return 'Die Zuschnitte gehen nicht hinaus: ihre Artikelnummern sind noch nicht gegen den Shop abgeglichen (Feld „abgleich“ im Beleg trägt kein Datum).';
  }
  const abweichungen = zuschnittArtikelAbweichungen(verkaufteArtikelTabelle(REZEPT_KOEPFE, odooVorlagen), b);
  if (abweichungen.length) return 'Die Zuschnitte gehen nicht hinaus: Tabelle und Beleg der Artikelnummern weichen ab (' + abweichungen.join('; ') + ').';
  return null;
}
function auslieferbareProdukte(odooVorlagen = ZUSCHNITT_ODOO_PRODUKT_VORLAGE, beleg) {
  if (zuschnittZurueckhaltung(odooVorlagen, beleg)) return [...PRODUKTE];
  return [...PRODUKTE, ...PRODUKT_ZUSCHNITTE.filter((z) => zuschnittRezeptKopf(z, odooVorlagen))];
}
function rezeptKoepfeAlle(odooVorlagen = ZUSCHNITT_ODOO_PRODUKT_VORLAGE, beleg) {
  const koepfe = Object.assign({}, REZEPT_KOEPFE);
  if (zuschnittZurueckhaltung(odooVorlagen, beleg)) return Object.freeze(koepfe);
  for (const z of PRODUKT_ZUSCHNITTE) { const kopf = zuschnittRezeptKopf(z, odooVorlagen); if (kopf) koepfe[z.slug] = kopf; }
  return Object.freeze(koepfe);
}
/* DIE MESSUNG, DIE VERLANGT: "wie viele deutsche Zeilen stehen im
   englischen Produkt?" — über den ECHTEN Lesepfad (`textLesen`/`textsatzSpracheAktiv`,
   dieselbe Funktion, die STRINGS/Feld-Labels tatsächlich liest), nicht nachgebaut.
   Registriert das EN-Modul über den ECHTEN Weg (`_textsatzModuleAusDepotAnmelden`),
   liest dann JEDEN Schlüssel, den das DE-Modul kennt, über `textLesen` — fällt der
   Kern für einen Schlüssel auf den eingebauten (deutschen) Wert zurück UND ist
   dieser Wert wortgleich mit dem DE-Modul, ist das eine deutsche Zeile im
   englischen Produkt: das EN-Modul deckt diesen Schlüssel nicht ab. */
function deutscheZeilenImEnglischenProdukt(V, deTexte, enModul) {
  const leck = [];
  V.setData(V.leeresDepot());
  const daten = V.getData();
  daten.textsatzModule = [enModul];
  V._textsatzModuleAusDepotAnmelden(daten);
  /* Selbst-Einlass-Sperre (04.10.2026): das englische Modul ist Vivodepots eigenes, im englischen Produkt AB WERK gebacken.
     Als Depot-Modul angemeldet, fielen die Texte der Schutzliste heraus und erschienen hier fälschlich als „kein Deutsch“ —
     darum dieselbe Stufe wie ab Werk für dieses Fach. */
  if (typeof V.textsatzModulPruefen === 'function' && V._TEXTSATZ_MODUL_REGISTRY) {
    const g = V.textsatzModulPruefen(enModul, { vertrauenswuerdig: true });
    if (g && g.gueltig) {
      const reg = V._TEXTSATZ_MODUL_REGISTRY;
      if (!reg.en) reg.en = Object.create(null);
      reg.en[''] = Object.assign(Object.create(null), reg.en[''] || {}, g.texte);
    }
  }
  daten.textsprache = 'en';
  for (const [kennung, deWert] of Object.entries(deTexte)) {
    const gelesen = V.textLesen(kennung);
    if (gelesen === deWert) leck.push(kennung);
  }
  return { anzahl: leck.length, kennungen: leck, gesamt: Object.keys(deTexte).length };
}

module.exports = {
  verkaufteArtikelTabelle, ORIGINALE_GESUNDHEIT_PFAD,
  REPO, EN_MODUL_PFAD, DE_MODUL_PFAD, DE_PRO_MODUL_PFAD, EN_PRO_MODUL_PFAD, ABGELEITETE_SPRACHMODULE, abgeleitetesSprachmodulQuelle, SPRACHANGEBOT_EN_PFAD, SPRACHANGEBOT_EN_PRO_PFAD, ABGELEITETE_SPRACHANGEBOTE, PRO_MODUL_PFAD, PRO_MODUL_PFAD_EN,
  proDokEnText,
  PRO_BEREICHS_ERSATZ_PFAD, PRO_VORLAGE_DE_PFAD, PRO_VORLAGE_EN_PFAD, PRO_SITUATIONEN_PFAD_DE, PRO_SITUATIONEN_PFAD_EN, PRO_NOTAR_TEMPLATE_PFAD_DE, PRO_NOTAR_TEMPLATE_PFAD_EN, PRO_AUSZUG_KENNUNGEN, PRO_AUSZUG_PFADE_DE, PRO_AUSZUG_PFADE_EN, PRO_E2_VORLAGE_KENNUNGEN, PRO_E2_VORLAGE_PFADE_DE, PRO_E2_VORLAGE_PFADE_EN, PRODUKTE, REZEPT_KOEPFE,
  BEREICHE_BEKANNT_PFAD, BEREICHE_BEKANNT_MIT_TEXTEN_PFAD, BEREICHE_BENENNEN_PFAD, MARKE_VIVODEPOT_PFAD, BEDINGUNGSKATALOG_PFAD, APP_ANGABEN_PFADE, ERSCHEINUNGSBILD_HEUTE_PFAD, ERSCHEINUNGSBILD_AB_WERK_PFAD, GRUNDSTIL_PFAD, modulDateienFuer,
  BEREICH_TEMPLATE_VERZEICHNIS, BEREICH_TEMPLATE_PFADE_PRIVAT_13, BEREICH_TEMPLATE_PFADE_PRO_6,
  DOKUMENT_MODUL_VERZEICHNIS, DOKUMENT_MODUL_PFADE_4, DOKUMENTE_DE_PFAD, KI_KORPUS_PFAD, RECHTSRAUM_DE_PFAD, RECHTSRAUM_BAUPLAN_PFADE, rechtsraumBauplanPfade, STANDARD_VORLAGEN_PFADE_4, BEREICHE_NATIV_KATALOG_PFAD, FELD_UMZUEGE_PFAD, FELD_UMZUEGE_PRO_PFAD, FORMAT_EINTRAG_PFADE, INHALT_MODUL_PFADE, HILFE_THEMEN_PFAD, HILFE_THEMEN_PRO_PFAD, LEBENSLAGEN_KATALOG_PFAD, AB_WERK_FIXTURE_VERZEICHNIS, AB_WERK_FIXTURE_PFADE_4,
  deutscheZeilenImEnglischenProdukt,
  PRODUKT_ZUSCHNITTE, ZUSCHNITT_KENNUNG, ZUSCHNITT_ODOO_PRODUKT_VORLAGE, BERUFSMODUL_VERZEICHNIS, berufsmoduleImBestand, zuschnitteAus, zuschnittRezeptKopf, auslieferbareProdukte, rezeptKoepfeAlle,
  ZUSCHNITT_ARTIKEL_BELEG_PFAD, zuschnittArtikelBelegLesen, zuschnittArtikelAbweichungen, zuschnittZurueckhaltung,
};
