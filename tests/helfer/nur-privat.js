'use strict';
/* ═════════════════════════════════════════════════════════════════════════════
   Tests, die nur im privaten Repo laufen können — sichtbar übersprungen, mit Grund (25.09.2026).

   Im öffentlichen Zuschnitt fehlen zurückgehaltene Dateien und die git-Geschichte des privaten Repos. Wer daran
   rot wird, weil eine DATEI fehlt, bleibt ganz privat (tools/zuschnitt-tests-privat.json, gemessen). Wer aus einem
   anderen Grund nicht laufen kann, steht HIER, je Datei mit den betroffenen Tests und einem der zwei Gründe:
     GIT      — der Test liest Refs oder Commits des privaten Repos (origin/u2-kanon, frühere Commit-Hashes);
     BESTAND  — der Test misst den ganzen privaten Bestand gegen eine Grundlinie; im Zuschnitt fehlt ein Teil davon;
     ZUSCHNITT — der Test prüft eine erzeugte Datei, deren Stempel der Zuschnitt-Bauer bewusst durch die Fassung ersetzt.
   Im öffentlichen Repo springen genau diese Tests auf skip, mit dem Grund im Protokoll. Im privaten Repo laufen sie
   alle — das verlangt tests/nur-privat-gegenstueck.test.js, das nie hinausgeht.

   ÖFFENTLICH ist ein Stand, dem tools/befund-ratsche.json fehlt: die Befund-Ratsche ist interner Arbeitsprozess und
   bleibt nach Regel drinnen (ZURUECK_INTERN in tools/veroeffentlichung-zuschnitt.js). Geht sie einmal hinaus, laufen
   die Tests unten öffentlich wieder — und werden sichtbar rot, nicht still grün.

   Einbinden: `const test = require('./helfer/nur-privat.js').testMitPrivat(__filename);` statt
   `const { test } = require('node:test');`. Die Liste ist eine Ratsche: tests/nur-privat-helfer.test.js verlangt, dass
   jeder Name im Test noch vorkommt und dass die Zahl der Einträge den Deckel nicht übersteigt.
   Erhebungsweg: node tools/zuschnitt-tests-messen.js --ziel <leer> (Abschnitt „anders").
   ═════════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.join(__dirname, '..', '..');
const GIT = 'liest Refs oder Commits des privaten Repos';
const BESTAND = 'misst den ganzen privaten Bestand gegen eine Grundlinie';
const ZUSCHNITT = 'prüft eine erzeugte Datei, deren Stempel der Zuschnitt durch die Fassung ersetzt';
const VORLAGEN = 'braucht zurückgehaltene Vorlagen (Klassen A bis C); öffentlich greift ihr erfundenes Gegenstück (je Name gemessen, privat geführt)';
const MARKE = path.join('tools', 'befund-ratsche.json');
const DECKEL = 108;   // 107 → 108 am 02.12.2026 (Entscheid je Eintrag, öffentlicher Probelauf 6ac8): pro-p03-abstand, der Rot-Beweis am Pro-Produkt, BESTAND.
                     // 103 → 107 am 01.12.2026 (Entscheid je Eintrag): mitschrift-ersatz-leer-traegt-definition (der echte Weg über eine Pro-Datei),
                     //   lese-app-ersetzte-bereiche, lese-app-sprache-seitenleiste und lese-app-anlass-sprache (die Pro-Fälle), BESTAND.
                     // 100 → 103 am 30.11.2026 (Entscheid je Eintrag, 30.11.2026, W1): pro-anordnung-stufe2, pro-betrieb-teilung-umzug, pro-stufe2-b01-b02-p24, BESTAND.
                     // 99 → 100 am 30.11.2026 (Wort der Gegenlesung je Eintrag): datum-eine-regel-je-sprache (pro-en), BESTAND.
                     // 98 → 99 am 30.11.2026 (Wort der Gegenlesung je Eintrag): dokumentmodul-datensatz-rundweg (Bank-Auszug Pro), BESTAND.
                     // 95 → 98 am 14.11.2026 (Wort der Gegenlesung, öffentlicher Probelauf 4cab66216): gestaltung-definition (ZUSCHNITT), proben-commits-im-kanon (GIT), sprachluecken-ratsche (BESTAND).
                     // 96 → 95 am 09.11.2026 (Verschärfung): die öffentliche .gitignore steht, die Merkdatei-Probe läuft auch öffentlich. 95 → 96 am 09.11.2026 (Wort der Gegenlesung): weckung-beim-schreiben, BESTAND. 94 → 95: katalog-statt-anzeige-index, BESTAND (öffentlich nur zwei Privat-Produkte).
                     // 93 → 94 am 07.11.2026 (Wort der Gegenlesung, öffentlicher Probelauf 9be434288): shl-einmaligkeit-zusage, nur der Rot-Beweis;
                     //   er holt den Stand vor dem Fix über git log -S aus der privaten Geschichte (GIT), öffentlich hat der Klon einen Commit.
                     // 94 → 93 am 05.11.2026 (Verschärfung, öffentlicher Lauf v1040): antwort-schema fährt Pro nur, wo es gebaut wird.
                     // 75 → 94 am 05.11.2026 (Wort der Gegenlesung, öffentlicher Lauf v1040): neunzehn Dateien, BESTAND (öffentlich nur zwei
                     //   Privat-Produkte, Pro-Textsätze und Module der Schicht 2 zurückgehalten); dazu ein Fall in der schon geführten Gerüst-Datei.
                     // 74 → 75 am 01.11.2026 (Wort der Gegenlesung, öffentlicher Lauf v956): pro-meldungen-deckung, BESTAND (öffentlich nur zwei Privat-Produkte).
                     // 73 → 74 am 28.10.2026 (Wort der Gegenlesung): testamentsform-pro-katalog, BESTAND (öffentlich nur zwei Privat-Produkte).
                     // 71 → 73 am 27.10.2026 (Wort der Gegenlesung, öffentlicher Lauf v955): pro-e1-anlaesse und situation-blocktitel-ab-werk,
                     //   BESTAND (öffentlich nur zwei Privat-Produkte); die Privat-Tests der zweiten Datei laufen öffentlich weiter.
                     // 64 → 71 am 25.10.2026 (Wort der Gegenlesung, öffentlicher Lauf v952): sechs Proben BESTAND (öffentlich nur zwei Privat-Produkte)
                     //   und zwei Tests aus abgeschaffte-begriffe, die das zurückgehaltene IPS-Begleittext-Modul lesen; je mit eigenem Grund.
                     // 63 → 64 am 20.10.2026 (Wort der Gegenlesung): modul-app-signieren-und-packen [Merkdatei], bis zum Fix von MERKDATEI-NICHT-IGNORIERT-OEFFENTLICH.
                     // 61 → 63 am 20.10.2026 (Wort der Gegenlesung): rechtsraum-reservierung-vier-produkte und laenderannahme-pruefen, BESTAND (öffentlich nur zwei Privat-Produkte).
                     // 59 → 61 am 20.10.2026 (Wort der Gegenlesung): schema-fassungen und schema-fassungen-ajv, GIT, öffentlicher Lauf v933.
                     // 47 → 59 am 20.10.2026 (Wort der Gegenlesung, Befund VORLAGEN-PORT-PROBEN-OHNE-HEIMAT): zwölf Dateien der
                     //   Kategorie VORLAGEN, je Name gemessen (öffentlich rot, mit den Vorlagen grün, privat grün).
                     // 47 war:   // 51 → 47 am 17.10.2026 (Verschärfung, öffentlicher Lauf, Portierung auf den Kanon): vier Dateien (marke-fremd-rand-sektor,
                     //   modul-schemas-klasse, vier-produkte-orte, stumme-zurueckweisung-waechter) gehen ganz zurück, weil sie Pro oder alle vier
                     //   Produkte voraussetzen (ZURUECK_SCHICHT2).
                     // 60 → 51 am 17.10.2026 (Verschärfung, Stufe 2 der Schicht-2-Grenze, Portierung auf den Kanon): neun Einträge zeigten auf Proben,
                     //   die nun ganz zurückgehalten werden (tools/veroeffentlichung-zuschnitt.js, ZURUECK_SCHICHT2) oder deren Datei der Zuschnitt aus
                     //   anderem Grund nicht trägt.
                     // 59 → 60 am 17.10.2026 (Portierung Schicht 2 auf den Kanon, Gegenlesung 09.10.2026): marke-fremd-rand-sektor, nur der Fall,
                     //   der die Berufsmodul-Datei der Schicht 2 liest (dazu ein Fall in der schon geführten Datei pro-struktur-wie-privat);
                     //   gefunden vom öffentlichen Lauf-Beleg v923 (BESTAND).
                     // 58 → 59 am 15.10.2026 (Wort der Gegenlesung, einzeln, Wagen V2a Antwort-Seed): antwort-seed-sicherbarkeit, nur die
                     //   Probe mit dem Kern von vor dem Wagen; sie liest ihn mit git show 4d9d3b9c3 aus der privaten Geschichte (GIT).
                     // 57 → 58 am 07.10.2026 (Gegenlesung erteilt, Befund FAKTENBASIS-SUITE-ZAHL-FORTGESCHRIEBEN): faktenbasis-suite-herkunft,
                     //   nur der Rot-Beweis; er fährt faktenbasis-erzeugen --ohne-suite, das das zurückgehaltene Wächter-Register lädt (BESTAND).
                     // 55 → 57 am 05.10.2026 (Gegenlesung erteilt, Befund ÖFFENTLICHE-CI-ROT): kdl-selbst-laden, nur der Ausgabewege-Test;
                     //   er lädt über tools/rundlauf-matrix.js das zurückgehaltene Referenzdepot (BESTAND), öffentlich rot an v917; dazu
                     //   hilfe-passwort-schluessel-aussage, nur der Test über den zurückgehaltenen Website-Export (BESTAND).
                     // 53 → 55 am 05.10.2026 (Gegenlesung erteilt, Befund ZUSCHNITT-TESTS-GIT-GESCHICHTE): huelle-auffuellen-stand-marke und
                     //   pruefe-standards-echt-gate lesen die private Geschichte (GIT), gefunden von zuschnitt-tests-messen am Studio-Wagen;
                     //   adr-commit-hashes-waechter und faktenbasis-erzeugen standen schon hier, dort kam nur der Testname dazu.
                     // 52 → 53 am 04.10.2026 (Gegenlesung erteilt): altkern-referenz liest das interne Fassungsregister (v894).
                     // 40 → 41 am 25.09.2026: ZUSCHNITT-Fall, gefunden in der Vorprobe des öffentlichen Stands
                     // 42 → 43 am 26.09.2026: build-datum-lockstep, öffentlich ein einziger Commit vom Tag der Veröffentlichung
                     // 43 → 44 am 26.09.2026: hooks-eigener-baum-suite, öffentlich ohne eingerichtete Hooks (GIT)
                     // 44 → 45 am 27.09.2026 (Gegenlesung erteilt): hooks-eigener-baum-suite entfällt (die Datei hält der require-
                     //   Fixpunkt ganz zurück, der Eintrag lief öffentlich ins Leere); dazu platzhalter-ausgeliefert und
                     //   modul-schemas-klasse, je nur der Teil, der eine zurückgehaltene Datei braucht (BESTAND).
                     //   Die +1 ist die Folge der Teilungs-Auflage: ein nur-privat-Test mit einem einzigen Fall ersetzt
                     //   eine sonst ganz private Datei (zuschnitt-tests-privat.json 107 → 109 statt 110).
                     // 45 → 46 am 27.09.2026 (Gegenlesung erteilt): workflow-uebersprungen-sichtbar, nur die Vorbedingung an
                     //   e2e-cross.yml — direkte Folge des Zurückziehens (bis E2E-CROSS-OEFFENTLICH-LEER gelöst); die Regel über alle
                     //   Workflows bleibt öffentlich, ihr Rot-Beweis läuft an einem erfundenen Ausschnitt (BESTAND)
                     // 46 → 49 am 28.09.2026 (Gegenlesung erteilt): drei Rot-Beweise mit privatem Commit (GIT), gefunden von npm test im
                     //   Zuschnitt v818; die Klasse hält die Suite-Probe [Zuschnitt·Git-Historie]
                     // 49 → 50 am 01.10.2026 (Gegenlesung erteilt): pre-commit-adr-referenzen-billig, die Gegenprobe fährt das Gate
                     //   über alle ADR-Referenzen des Bestands; öffentlich fehlen zurückgehaltene ADRs (BESTAND), gefunden von
                     //   npm test im Zuschnitt v843
                     // 50 → 52 am 02.10.2026 (Gegenlesung erteilt, je Test einzeln): qrcode-kopie-gleichlauf und sbom-pflegen, je nur
                     //   der Test, der die SBOM-Träger gegen die Dateien des Repos hält; die SBOM nennt das Studio als Träger der
                     //   QR-Bibliothek, die Studio-Datei hält der Zuschnitt zurück (BESTAND), gefunden von npm test im Zuschnitt v857.
                     //   Der Befund ZUSCHNITT-TRAEGER-AUSSERHALB holt den Deckel auf 50 zurück.

const NUR_PRIVAT = {
  // 14.11.2026 (Wort der Gegenlesung, öffentlicher Probelauf 4cab66216): die zwei Tests lesen die ADR der Gestaltungsdefinition;
  // sie ist noch Entwurf, und der Zuschnitt hält Entwurfs-ADRs zurück. Öffentlich: „ADR nicht gefunden (genau eine Datei erwartet)“.
  "tests/gestaltung-definition.test.js": { grund: ZUSCHNITT, tests: [
    "[Definition·e] die Prüfsumme der Definition steht in der ADR",
    "[Definition·Rot-Beweis] ändert sich die Definition ohne ADR-Nachtrag, ist der Wächter rot",
  ] },
  // 14.11.2026 (Wort der Gegenlesung, öffentlicher Probelauf 4cab66216): beide Tests fragen, ob die genannten Commits Vorfahren des
  // Stands sind (GIT); der öffentliche Klon hat einen Commit und kennt die private Geschichte nicht.
  "tests/proben-commits-im-kanon.test.js": { grund: GIT, tests: [
    "[Proben-Commits·Kanon] jeder Commit, den eine Probe am echten Repo beim Hash nennt, ist Vorfahr des Stands",
    "[Proben-Commits·Kanon·Rot-Beweis] ein Hash aus einem lokalen Zweig oder ein erfundener wird gefunden",
  ] },
  // 14.11.2026 (Wort der Gegenlesung, öffentlicher Probelauf 4cab66216): die Grundlinie ist am privaten Bestand erhoben (BESTAND);
  // öffentlich backt das Produkt mit den Ersatz-Vorlagen, deren Texte keine Kennung im Satz haben (Teil C gemessen 105 statt 26).
  "tests/sprachluecken-ratsche.test.js": { grund: BESTAND, tests: [
    "[Sprachlücken·Ratsche] Teil B und Teil C stehen genau auf der Grundlinie",
  ] },
  // 07.11.2026 (Wort der Gegenlesung, öffentlicher Probelauf 9be434288): der Rot-Beweis holt den Stand vor dem Fix mit
  // git log -S und git show <sha>^ aus der privaten Geschichte (GIT); öffentlich: „invalid object name <sha>^“ im Klon mit einem Commit.
  "tests/shl-einmaligkeit-zusage.test.js": { grund: GIT, tests: [
    "[Einmalig·Rot-Beweis] vor dem Fix fehlen Erkennung und Ergebnis, das Zeichen steht offen, die Hilfe sagt „einmal abrufbar“ ohne Bedingung; ein gepflanzter Text macht den Wächter rot",
  ] },
  // 20.10.2026 (Wort der Gegenlesung, öffentlicher Lauf v933): öffentlich gibt es nur die zwei Privat-Produkte; Pro bleibt drinnen,
  // wie bei den vier Pro-Dateien vom 17.10.2026 (BESTAND). Öffentlich: „Vorbedingung: vier Produkte, 2 !== 4“ bzw. „mindestens ein Pro-Modul ist geführt“.
  "tests/rechtsraum-reservierung-vier-produkte.test.js": { grund: BESTAND, tests: [
    "[R1·Reservierung·a] in allen vier Produkten ist jeder Ab-Werk-Rechtsraum-Code am Selbst-Einlass reserviert",
  ] },
  "tests/laenderannahme-pruefen.test.js": { grund: BESTAND, tests: [
    "[Länderannahme · R1] geführt sind auch der Kern und jedes Pro-Modul der vier Produkte, jede Datei mit Grundlinie",
  ] },
  // 20.10.2026 (Wort der Gegenlesung, öffentlicher Lauf v933): die Fassungen der Schemas liegen als Blobs in der privaten Geschichte
  // (GIT); öffentlich: „git cat-file blob 79306b8e…: bad file“ bzw. „design-modul/1: Blob 5e075d57… nicht im Repo“.
  "tests/schema-fassungen.test.js": { grund: GIT, tests: [
    "[Schema-Fassungen·live] liefert jede Adresse 200 und den verzeichneten Inhalt, meldet das Werkzeug nichts",
    "[Negativprobe] Schema-Fassungen live: eine 404 und ein abweichender Inhalt werden je genannt",
    "[Schema-Fassungen] jedes Schema mit $id unter vivodepot.de/schemas ist verzeichnet, jede Fassung wiederherstellbar",
    "[Schema-Fassungen] die ausgelieferte Fassung weicht vom Kanon nur im $id ab, mit eigener Adresse",
    "[Schema-Fassungen] index.json nennt nur Name, Fassung, Adresse und Prüfsumme",
    "[Schema-Fassungen] --ordner schreibt genau den geprüften Inhalt",
    // 07.11.2026 (Wort der Gegenlesung, öffentlicher Probelauf 9be434288): die Erreichbarkeit der Fassungen liest die
    //   Geschichte von HEAD; der öffentliche Klon hat einen Commit (GIT). Der Rot-Beweis daneben baut sein eigenes Repo und läuft weiter.
    "[Schema-Fassungen·erreichbar] jeder Blob des Verzeichnisses hängt an der Geschichte von HEAD, nicht nur am Objektspeicher",
  ] },
  "tests/mit-modul/schema-fassungen-ajv.test.js": { grund: GIT, tests: [
    "[Schema-Fassungen·Ajv strict] jede ausgelieferte Datei übersetzt mit Ajv 2020, strict",
    "[Schema-Fassungen·Ajv strict·Rot-Beweis] ein unbekanntes Schlüsselwort im Schema bricht die Übersetzung",
  ] },
  // 20.10.2026 (Wort der Gegenlesung, Befund VORLAGEN-PORT-PROBEN-OHNE-HEIMAT): Kategorie VORLAGEN. Je Datei die Namen, die
  // ein internes Messwerkzeug öffentlich rot, mit den gemessenen Vorlagen grün und privat grün misst. Welche Vorlagen, steht in
  // der Messung, die drinnen bleibt; ein interner Wächter hält jeden Eintrag gegen sie.
  "tests/vollmacht-generator.test.js": { grund: VORLAGEN, tests: [
    "[Vollmacht·3] auswahlPaarGruppe — Einleitung + gewählte Punkte (je mit ja/nein-Kästchen) + Schlusswort, nur bei mindestens einer Wahl",
    "[Vollmacht·Konsistenz] JEDER auswahlPaar/mehrfachauswahl/freitextSatz-Text ist eine exakte Teilzeichenkette des signierten Wortlauts",
    "[Vollmacht·Konsistenz] die festen Eingangsformel-Absätze sind exakte Teilzeichenketten des Wortlauts",
    "[Vollmacht·Zug5] jede im Wortlaut referenzierte Hinweis-Nummer hat einen tatsächlich ausgegebenen Baustein",
    "[Vollmacht·Zug5·Gegenprobe] ohne den Hinweis-Baustein wird die Probe tatsächlich rot (kein stummer Wächter)",
  ] },
  "tests/anker-und-certs-echte-kette.test.js": { grund: VORLAGEN, tests: [
    "[A352·Gegenprobe] derselbe Lauf mit dem ECHTEN Anker liefert wieder alle vier",
    "[A352·Melder] die vier amtlichen Vorlagen bestehen die echte Kette — echter Anker, echte Zertifikate",
    "[A352·Stolperdraht] der Boot-Lauf füllt das Set — wer mit injiziertem Anker misst, muss leeren",
    "[A352·Stolperdraht·Rot-Beweis] ohne Leeren wäre der Anker-Rot-Beweis stumpf",
  ] },
  "tests/k8-byte-gleichheit.test.js": { grund: VORLAGEN, tests: [
    "[K8·1] dokumentHTML() ist direkt über den Modul-Namen aufrufbar, nicht nur über die vier Alt-Namen",
    "[K8·Byte-Gleichheit] KI — dokumentHTML('ki-verfuegung') == altes kiDokumentHTML() (Zug-0-Fixture)",
    "[K8·Byte-Gleichheit] PV — dokumentHTML('patientenverfuegung') == altes pvDokumentHTML() (Zug-0-Fixture)",
  ] },
  "tests/betreuungsverfuegung-generator.test.js": { grund: VORLAGEN, tests: [
    "[Betreuung·Konsistenz] JEDER refMehrfach(Voll)-/freitextSatz-Rahmensatz ist eine exakte Teilzeichenkette des signierten Wortlauts",
    "[Betreuung·Konsistenz] der Ersatzperson-Satz ist — je Teilsatz, PDF-Zeilenumbruch-Artefakt getrennt geprüft — im Wortlaut enthalten",
    "[Betreuung·Konsistenz] die feste Eingangsformel ist — je Teilsatz, PDF-Zeilenumbruch-Artefakt getrennt geprüft — im Wortlaut enthalten",
  ] },
  "tests/wizard-pvwiz.test.js": { grund: VORLAGEN, tests: [
    "3c) Dokument-Generator ist Zusammensteller: gewählte Bausteine 1:1, Bezugssatz, Sentinel raus",
    "3f) Eingangsformel-Prefill aus Personendaten (Bereich 1), Platzhalter als Fallback",
  ] },
  "tests/textsatz-dokumentmodule-u2-adr-333.test.js": { grund: VORLAGEN, tests: [
    "[U2-ADR-333] ein Sprachmodul aendert einen Dokument-Wortlaut — ohne eine Zeile im Kern",
    "[U2-ADR-333·rot] ein Array-Element wechselt, und zwar NICHT das erste",
  ] },
  "tests/pv-generator-byte-identisch.test.js": { grund: VORLAGEN, tests: [
    "PV-Gate: pvDokumentAbschnitte byte-identisch zur Golden-Fixture (42 Fälle)",
    "PV-Gate: pvDokumentHTML byte-identisch zur Golden-Fixture (42 Fälle)",
  ] },
  "tests/ki-generator.test.js": { grund: VORLAGEN, tests: [
    "Erlaubnis-voll: alle sieben Abschnitte, feste Bausteine, Platzhalter gefüllt",
    "Untersagung ist der Eingang: nur Eingangsformel + Grundentscheidung + Schlussformel",
  ] },
  "tests/anschrift-ausgaben-spiegel.test.js": { grund: VORLAGEN, tests: [
    "[Anschrift·Spiegel] alle Teile eingetragen: jede Ausgabe nimmt die Teile",
    "[Anschrift·Spiegel] nur der Ort eingetragen: keine Ausgabe verliert die bisherige Zeile",
  ] },
  "tests/a461-geburtsjahr-rueckfall.test.js": { grund: VORLAGEN, tests: [
    "[A461] Vollmacht-Eingangsformel nennt das Geburtsjahr, wenn kein volles Datum vorliegt",
    "[A461] volles Geburtsdatum sticht das Geburtsjahr (kein Widerspruch, wenn beide gesetzt sind)",
  ] },
  "tests/trust-basistemplate-signatur.test.js": { grund: VORLAGEN, tests: [
    "1b Wächter: basistemplate-inhalte.json === STANDARD_VORLAGEN (kanonisch, pro id)",
  ] },
  "tests/a460-zweiter-nachname.test.js": { grund: VORLAGEN, tests: [
    "[A460] Vollmacht-Eingangsformel nennt beide Nachnamen",
  ] },
  // 04.10.2026 (Gegenlesung erteilt): das Fassungsregister ist intern; der Rest der Datei (Auswahl, Rot-Beweise, benannter Abbruch) bleibt öffentlich.
  "tests/altkern-referenz.test.js": { grund: BESTAND, tests: [
    "[Altkern-Referenz] das echte Register liefert eine Referenz",
  ] },
  // 02.10.2026 (Gegenlesung erteilt): die SBOM nennt bei qrcode-generator das Studio als zusätzlichen Träger; die Träger werden
  // per Marker in den Dateien des Repos gesucht, und die Studio-Datei hält der Zuschnitt zurück. Die Rot-Beweise mit
  // erfundenen Dateien bleiben öffentlich. Befund ZUSCHNITT-TRAEGER-AUSSERHALB.
  "tests/qrcode-kopie-gleichlauf.test.js": { grund: BESTAND, tests: [
    "[QR-Kopie] jede weitere Kopie ist byte-gleich, und die SBOM nennt genau diese Träger",
  ] },
  "tests/sbom-pflegen.test.js": { grund: BESTAND, tests: [
    "[SBOM-Pflege] echte vivodepot.html + echte SBOM: keine Drift (Positivkontrolle des Ist-Zustands)",
  ] },
  // 01.10.2026 (Gegenlesung erteilt): das Gate prüft jede ADR-Referenz des ganzen Bestands gegen docs/adr/; im Zuschnitt
  // fehlen die zurückgehaltenen ADRs. Der Rot-Beweis daneben bleibt öffentlich (er braucht nur die erfundene Nummer).
  "tests/pre-commit-adr-referenzen-billig.test.js": { grund: BESTAND, tests: [
    "[pre-commit·billig·Gegenprobe] eine Reservierungsliste ohne ADR-Nummer im zweck-Text ist grün",
  ] },
  // 28.09.2026 (Gegenlesung erteilt): drei Rot-Beweise holen per `git show` einen Stand, den nur die private Geschichte
  // trägt — gefunden von npm test im Zuschnitt v818; die Klasse hält eine eigene Suite-Probe (Zuschnitt·Git-Historie).
  "tests/code-listen-freigabe.test.js": { grund: GIT, tests: [
    "[Codelisten·Freigabe·Rot-Beweis] die Vorstände von NOTICE/THIRD_PARTY fallen",   // git show 18b3d6456
  ] },
  "tests/fhir-display-offizieller-begriff.test.js": { grund: GIT, tests: [
    "[FHIR·display·Rot-Beweis] die LOINC-Liste von c30128b6a und der eigene Name als display fallen",   // git show c30128b6a
  ] },
  "tests/antwort-seed-sicherbarkeit.test.js": { grund: GIT, tests: [
    "[Sicherbarkeit·Kern vor dem Wagen] der Kern von vor dem Wagen öffnet eine Sicherung mit Seed; über einen Schemasprung schreibt er nichts, sonst trägt seine nächste Sicherung den Seed weiter",   // git show 4d9d3b9c3
    "[Sicherbarkeit·Kern vor dem Wagen·gleiches Schema] auf derselben Schemastufe trägt die nächste Sicherung des alten Kerns den Seed weiter",   // git show 4d9d3b9c3
    "[Sicherbarkeit·Kern vor dem Wagen·Rot-Beweis] ohne Versionstor schriebe er über den Sprung; auf gleicher Stufe fiele ein verlorener Seed auf",   // git show 4d9d3b9c3
  ] },
  "tests/wiederherstellungs-code.test.js": { grund: GIT, tests: [
    "[WHC·#3] der Kern von vor dem Bau öffnet eine Datei mit Hülle mit dem Passwort; eine Datei mit kaputtem Pflichtfeld nicht",   // git show 875d31856
  ] },
  "tests/workflow-uebersprungen-sichtbar.test.js": { grund: BESTAND, tests: [
    "[Workflow·übersprungen·e2e-cross] beide Jobs von e2e-cross haben den Zweig",
  ] },
  "tests/adr-commit-hashes-waechter.test.js": { grund: BESTAND, tests: [
    "[ADR-Hash-Wächter] die echten ADR-Dateien tragen heute keine tote Commit-Hash-Referenz",
    // 05.10.2026 (Gegenlesung erteilt): liest den Betreff der veröffentlichten Gegenstücke per git log (GIT).
    ["[ADR-Hash-Wächter·nicht veröffentlicht] jede benannte Ausnahme hat ein veröffentlichtes Gegenstück mit gleichem Betreff", GIT],
  ] },
  "tests/adr-konformitaet-pruefen.test.js": { grund: BESTAND, tests: [
    "[Konformitäts-Wächter] pruefung auf eine WIRKLICH existierende Probe ist GRÜN (Positivkontrolle)",
    "[Konformitäts-Wächter·226 Klasse B] ZWEITE pruefung-Zeile eines Blocks, die auf nichts passt, ist ROT — vor U2-ADR-226 unsichtbar",
    "[Konformitäts-Wächter·226 Gegenprobe] MEHRERE pruefung-Zeilen, die alle einzeln korrekt auflösen, bleiben GRÜN — Mehrfachbindung ist der Normalfall, kein Fund",
    "[Konformitäts-Wächter] gegen den echten Bestand: die vier Zahlen sind plausibel",
    "[Konformitäts-Wächter] Negativkontrolle: die unveränderte Kopie lässt das Gate grün",
    "[Konformitäts-Wächter] Positivkontrolle: eine verstümmelte pruefung-Zeile macht das Gate ROT — und die Entschärfung wieder GRÜN",
    "[Konformitäts-Wächter] Positivkontrolle YAML-Form: eine verstümmelte pruefung-Zeile macht das Gate ROT — und die Entschärfung wieder GRÜN",
  ] },
  "tests/adr-praefix-ratsche-pruefen.test.js": { grund: GIT, tests: [
    "[ADR-Ratsche] --arbeitsstand: der Arbeitsbaum fügt gegen den Vorfahren mit origin/u2-kanon keine neue präfixlose ADR-Nummer hinzu",
    "[ADR-Ratsche] Basis nach einem Rebase: alter Remote-Stand kein Vorfahr → Vorfahr mit dem Kanon",
  ] },
  "tests/adr-referenzen-waechter.test.js": { grund: BESTAND, tests: [
    "[ADR-Referenzen-Wächter] Negativkontrolle: die unveränderte Kopie lässt das Gate grün",
    "[ADR-Referenzen-Wächter] das echte Produkt trägt heute keine unbekannte ADR-Referenz",
  ] },
  "tests/ausgabewege-proben.test.js": { grund: BESTAND, tests: [
    "[Ausgabewege·Proben] jeder Ausgabeweg des Inventars ist an eine Probe am Artefakt gebunden, oder als Lücke benannt",
    "[Ausgabewege·Proben·Rot-Beweis] ein neuer Weg ohne Bindung, eine veraltete Bindung, ein fehlender Titel und eine unbegründete Lücke werden gefunden",
    "[Ausgabewege·Proben·Formate] jedes Format der Export-Registry hat eine Probe am Inhalt, und die Bindung nennt kein Format, das es nicht gibt",
  ] },
  "tests/aussagen-register-und-waechter.test.js": { grund: BESTAND, tests: [
    "[W-aussagen] die Träger werden GEFUNDEN, nicht aufgezählt — auch die Anwendungen",
  ] },
  "tests/build-dateipruefsumme.test.js": { grund: BESTAND, tests: [
    "[Dateiprüfsumme] echte vivodepot.html + echte vivodepot.html.sha256: keine Drift (Positivkontrolle des Ist-Zustands)",
  ] },
  // Beide lesen Kern-Änderungen bzw. den ersten Commit aus der Historie. Öffentlich ist die Historie ein einziger
  // Commit vom Tag der Veröffentlichung; liegt der nach BUILD_DATUM, fallen beide, ohne dass am Kern etwas falsch ist.
  "tests/build-datum-lockstep.test.js": { grund: GIT, tests: [
    "[Lockstep·Ist] BUILD_DATUM ist nicht älter als die jüngste inhaltliche Änderung an vivodepot.html",
    "[Lockstep·Form] BUILD_DATUM ist ISO, nicht in der Zukunft und nicht absurd alt",
  ] },
  "tests/dateisatz-parst.test.js": { grund: BESTAND, tests: [
    "[Dateisatz] jede ausgelieferte Datei ist gültig — JS parst, JSON parst",
  ] },
  "tests/docx-streichung-gegenprobe.test.js": { grund: GIT, tests: [
    "[Zug3.1·Rot-Beleg am Gegenstand] der Kern VOR der Streichung liest window.docx, der heutige nicht",
    "[Zug3.1·DIE GEGENPROBE] PDF, Datensatz und QR tragen unverändert — kein Feld verschwindet",
  ] },
  "tests/dokumente-rechtsraum-umzug-rundlauf.test.js": { grund: GIT, tests: [
    "[U2-ADR-505·Rundlauf] .rechtsraumKatalog: alter Bündel-Inhalt === Inhalt des DE-Moduls tools/rechtsraum-de-modul.json (Gerüst-Schnitt S3)",
    "[U2-ADR-505·Rundlauf] .dokumente: alter Bündel-Inhalt === neuer AB_WERK_DOKUMENTE_DE-Inhalt (beide voll gebootet)",
    "[U2-ADR-505·Rundlauf] die drei Motoren-Konstanten (PV_BMJ/VOLLMACHT_BMJ/KI_KORPUS) tragen nach der Materialisierung dieselben Schritte wie am alten Kanon",
  ] },
  "tests/druckt-rot-ohne-exit-klasse.test.js": { grund: BESTAND, tests: [
    "[Klasse·druckt ✗/ROT·Positivkontrolle] der Suchraum ist besetzt, und die Positivliste führt nur noch Werkzeuge, die es gibt und die diese Bauform wirklich tragen",
  ] },
  "tests/faktenbasis-aktualitaet.test.js": { grund: BESTAND, tests: [
    "[Wächter] node tools/faktenbasis-erzeugen.js --check ist heute grün (Exit 0) — gegen die echte docs/faktenbasis.md",
    "[Zurückgenommen] dieselbe Temp-Datei ohne Manipulation ist wieder grün",
  ] },
  "tests/faktenbasis-check-nennt-die-zeile.test.js": { grund: BESTAND, tests: [
    "[Werkzeug · Rot-Beweis · nicht messbar] ein nicht ladbares Wächter-Register ist NICHT MESSBAR, mit Zeile und Grund, Exit 1",
  ] },
  "tests/bindung-pruefen.test.js": { grund: BESTAND, tests: [
    "bindung-098-nachtrag-gemeinsame-pruefung: Fundament löst Punkt 1/2/4 ein und jede Bindung nutzt es",
  ] },
  "tests/faktenbasis-erzeugen.test.js": { grund: GIT, tests: [
    ["[ADR-Register] doppelt vergebene Nummern (Nachtrag-Dateien) bleiben als zwei Einträge erhalten", BESTAND],
    "[Rot⇄Grün] nach Wiederherstellung der echten Datei stimmt --check wieder überein",
    // 05.10.2026 (Gegenlesung erteilt): der Test wurde umbenannt, der alte Name lief ins Leere; jetzt hält testMitPrivat jeden Namen.
    "[Faktenbasis·Commit] nur ein von origin/u2-kanon erreichbarer Commit wird gestempelt (Stand Kanon), ein loser nicht",
  ] },
  "tests/faktenbasis-suite-herkunft.test.js": { grund: BESTAND, tests: [
    "[Suite-Herkunft·Rot-Beweis] --ohne-suite auf der alten Zeile schreibt keine Zahl, sondern die letzte Messung",
  ] },
  "tests/faktenbasis-ohne-suite.test.js": { grund: BESTAND, tests: [
    "[Gegenprobe] --ohne-suite gegen eine unveränderte Datei bleibt --check-grün",
  ] },
  "tests/git-umgebung-pflicht.test.js": { grund: BESTAND, tests: [
    "[U2-ADR-232·dritte-Pruefung] der echte Bestand traegt keine NEUE git-Aufrufstelle cwd: REPO ohne env-Option",
  ] },
  "tests/git-umgebung-pruefen.test.js": { grund: BESTAND, tests: [
    "[Git-Umgebung·Gate] der echte Bestand (tests/, tools/, scripts/) weicht nicht von der Grundlinie ab",
    "[Git-Umgebung·Positivkontrolle] die 32 `repoOhneEnv`-Dateien tragen wirklich eine Fundstelle — die Grundlinie ist kein Leerlauf",
  ] },
  "tests/gitignoriert-pruefen.test.js": { grund: BESTAND, tests: [
    "[gitignoriert-pruefen] ein Pfad unter einem real gitignorierten Verzeichnis gilt als absichtlich ausgeschlossen",
  ] },
  "tests/handkopien-gegen-original.test.js": { grund: BESTAND, tests: [
    "[U2-ADR-262] jede geführte Handkopie stimmt mit ihrem Original überein",
    "[U2-ADR-262 · Gegenprobe] `schreiber` ist eine benannte, keine stille Ausnahme",
  ] },
  // Liest core.hooksPath des privaten Arbeitsbaums. Der öffentliche Zuschnitt trägt in hooks/ nur _hook-log.sh und setzt keinen
  // Hook-Pfad; außerhalb von CI wäre die Probe dort rot, ohne dass etwas falsch ist.
  // 05.10.2026 (Gegenlesung erteilt, Befund ÖFFENTLICHE-CI-ROT): der Website-Export der Hilfe ist zurückgehalten (BESTAND);
  // die übrigen Proben der Datei lesen nur Textsätze und Kern und laufen öffentlich.
  "tests/hilfe-passwort-schluessel-aussage.test.js": { grund: BESTAND, tests: [
    "[Passwort-Schlüssel] der Website-Export sagt es nirgends",
  ] },
  "tests/hooks-laufen-wirklich.test.js": { grund: BESTAND, tests: [
    "[Hooks] core.hooksPath zeigt ins eigene Arbeitsverzeichnis, und die Hooks sind die versionierten",
  ] },
  // 05.10.2026 (Gegenlesung erteilt): die Rot-Beweise holen den Kern der Fassungen v857, v818 und v843 per git log/show
  // aus origin/u2-kanon (GIT). Die übrigen Proben der Datei laufen öffentlich.
  "tests/huelle-auffuellen-stand-marke.test.js": { grund: GIT, tests: [
    "[Auffüllen] eine kleine Änderung ändert keine Länge — Rot-Beweis am Stand davor",
    "[Ältere Fassung·v818] öffnet die neue Datei (aufgefüllt, ohne Zeitpunkt) fehlerfrei — und was ihr Konfliktvergleich tut",
    "[Ältere Fassung·v843] öffnet die neue Datei (aufgefüllt, ohne Zeitpunkt) fehlerfrei — und was ihr Konfliktvergleich tut",
  ] },
    "tests/invarianten-register.test.js": { grund: BESTAND, tests: [
    "[Invarianten-Register] das echte Register ist stimmig: Proben geöffnet und auffindbar, Grundlinie exakt",
    "[Invarianten-Register·CLI] ohne Argument: Exit 0 und die ungemessene Hälfte steht in der Ausgabe",
  ] },
  // 05.10.2026 (Gegenlesung erteilt, Befund ÖFFENTLICHE-CI-ROT): die Ausgabewege-Probe fährt die Rundlauf-Matrix über das
  // zurückgehaltene Referenzdepot (BESTAND). Die übrigen KDL-Proben der Datei laufen öffentlich.
  "tests/kdl-selbst-laden.test.js": { grund: BESTAND, tests: [
    "[KDL·Ausgabewege] nur die ISiK-Datei trägt etwas aus der KDL, und nur Code und Anzeigetext von AM160103 und AM160199",
  ] },
  "tests/kern-html-path-absicht.test.js": { grund: BESTAND, tests: [
    "[Absicht·Ratsche] die Grundlinie führt nur Dateien, die es noch gibt und die weiter ohne Absicht sind — Abgänge werden gestrichen",
  ] },
  "tests/krypto-block-propagation.test.js": { grund: GIT, tests: [
    "[Klasse-A] W-Hüllenschicht: das echte Repo ist vollständig propagiert",
  ] },
  "tests/leere-messung-suchen.test.js": { grund: BESTAND, tests: [
    "[2.1] die echte Fassung von katalogbindung-messen.js ist sauber — der Fall ist behoben",
  ] },
  "tests/migration-stufen.test.js": { grund: BESTAND, tests: [
    "[Deckung] Stufen mit `geprueftIn` zeigen auf eine Datei, die es gibt",
  ] },
  "tests/mit-modul/fremdparser-fehlt-wird-rot.test.js": { grund: BESTAND, tests: [
    "[Fremdmodul·Ausbeute] die Suche findet die bekannten Fremdparser und ihre Nutzer",
  ] },
  // 05.10.2026 (Gegenlesung erteilt): `git rev-parse <commit>^` am letzten Commit von itb-shacl.mjs. Öffentlich grün nur, wenn die
  // Datei nach dem ersten Veröffentlichungs-Commit noch einmal geändert wurde; das hängt von der öffentlichen Geschichte ab
  // (überholt den Beschluss vom 01.10.2026, der den Test draußen ließ).
  "tests/pruefe-standards-echt-gate.test.js": { grund: GIT, tests: [
    "[Standards-echt-Gate·Werkzeug fehlt] ohne Werkzeug: eigener Exit und „KEIN roter Prüfbefund\" — am echten Skript, über einen Bereich mit Anlass",
  ] },
  "tests/register-zahl-nicht-gepinnt.test.js": { grund: BESTAND, tests: [
    "[Register-Zahl] kein Test pinnt die Zahl der Register, und die Beispielliste steht nur in tests/helfer/register-beispiele.js",
  ] },
  "tests/rohe-steuerzeichen-pruefen.test.js": { grund: GIT, tests: [
    "[Steuerzeichen-Ratsche] --arbeitsstand: der Arbeitsbaum fügt gegen den Vorfahren mit origin/u2-kanon keine neue Zeile mit rohem Steuerzeichen hinzu",
    "[Steuerzeichen-Ratsche] Basis nach einem Rebase: alter Remote-Stand kein Vorfahr → Vorfahr mit dem Kanon",
  ] },
  "tests/u2-adr-257-format-schreiber.test.js": { grund: GIT, tests: [
    "[U2-ADR-257·A] ein Bestandsmodul OHNE schreiber erzeugt byte-identisch denselben Text wie vor dem Zug",
    "[U2-ADR-257·A] der Kern von vorher kennt den Schlüssel `schreiber` NICHT — sonst misst Gruppe A nichts",
  ] },
  "tests/wahrhaftigkeit-fristen.test.js": { grund: BESTAND, tests: [
    "[Block5] Negativkontrolle: die unveränderte Kopie lässt das Gate grün",
    "[Block5] Positivkontrolle: eine erfundene „Alle 12 Monate\" macht das Gate ROT",
    "[Block5] das echte Produkt trägt keine unklassifizierte Aussage (Grundlinie aktuell)",
  ] },
  "tests/wizard-optionen-aus-materialisieren-u2-adr-341.test.js": { grund: GIT, tests: [
    "[U2-ADR-341 · Rot-Beweis 1] A1b real vollzogen: Optionen byte-gleich zum Kern VOR dem Umzug (Commit-Vergleich)",
  ] },
  // liest das IPS-Begleittext-Modul, das zurückgehalten wird; die übrigen sechs Tests der Datei laufen öffentlich.
  // 01.11.2026 (Wort der Gegenlesung, öffentlicher Lauf v956): dazu die Probe über die englische Angehörigen-Vorlage,
  // die ab Werk drinnen bleibt (Zuschnitt, Klassen A bis C); öffentlich fehlte die Datei (ENOENT).
  "tests/abgeschaffte-begriffe.test.js": { grund: BESTAND, tests: [
    "[Abgeschafft·IPS] der englische IPS-Begleittext trägt keinen alten Vorsorgebegriff (Sektionstitel „Advance Directives“ ist der IPS-Name)",
    "[Abgeschafft·Geltung] das Register liest nur Vivodepots eigenen Wortlaut, kein Modul eines anderen Rechtsraums",
    "[Abgeschafft·Angehörige] die englische Angehörigen-Vorlage trägt keinen abgeschafften Begriff",
  ] },
  // 25.10.2026 (Wort der Gegenlesung, öffentlicher Lauf v952): seit v933 neue Proben, die Pro, alle vier Produkte oder
  // zurückgehaltene Werkzeuge voraussetzen; je Test der eigene Grund.
  // setzt beide Pro-Produkte voraus; öffentlich gehen nur die zwei Privat-Produkte hinaus
  "tests/geruest-schnitt-dokumente-leer-produkt-voll.test.js": { grund: BESTAND, tests: [
    "[Gerüst-Schnitt S2+S6·Rot-Beweis] ein Produkt ohne Bauplan-Ergänzung und KI-Datei trägt die Dokument-Schritte nicht",
    "[Gerüst-Schnitt S2+S6·Pro] Pro trägt nur die Schritte der Patientenverfügung, kein Dokumentmodul, keinen Korpus, keine Vollmacht",
  ] },
  // öffnet pro-de und pro-en; öffentlich gehen nur die zwei Privat-Produkte hinaus
  "tests/haustiere-eigener-bereich.test.js": { grund: BESTAND, tests: [
    "[Tiere·Pro] ein Pro-Depot mit Tieren von heute findet sie unter pets, ohne Verlust (DE und EN); Privat wie bisher",
    "[Tiere·Pro·Rundweg] altes Pro-Depot mit Tieren: nach Öffnen und nach zweitem Speichern und Öffnen sichtbar, am neuen Ort und in der Ausgabe",
    "[Tiere·Pro·Rundweg·Rot-Beweis] ohne Speichern und Öffnen (kein Umzug, nichts geweckt) fehlen Ablage, Anzeige und Ausgabe",
  ] },
  // verlangt alle vier Produkte; öffentlich gehen nur die zwei Privat-Produkte hinaus
  "tests/staatsangehoerigkeit-rechtsraum.test.js": { grund: BESTAND, tests: [
    "[Staatsangehörigkeit·PID] in allen vier Produkten trägt nationalities ISO-Codes aus der Liste, nie die Bezeichnung",
  ] },
  // baut einen Pro-Kern; öffentlich gehen nur die zwei Privat-Produkte hinaus
  "tests/fach-ganze-einheiten.test.js": { grund: BESTAND, tests: [
    "[Fach·Definitionseinheit] die Mitschrift ab Werk im Fach trägt keine Bürgerdaten",
  ] },
  // USD verwenden nur zurückgehaltene Produkte; öffentlich steht der Code unbenutzt in der Liste, das schadet niemandem
  "tests/codeliste-iso4217.test.js": { grund: BESTAND, tests: [
    "[ISO 4217·Nur verwendete Codes] jeder Code der Liste wird von einem ausgelieferten Template verwendet",
  ] },
  // die Positivkontrolle verlangt mindestens zehn schreibende Werkzeuge mit Testlauf; öffentlich sind es vier, die übrigen bleiben zurück
  "tests/schalter-pruefen.test.js": { grund: BESTAND, tests: [
    "[Schalter·Klasse] jedes schreibende Werkzeug mit Testlauf ruft schalterPruefen(module), bevor es etwas tut",
  ] },
  // 27.10.2026 (Wort der Gegenlesung, öffentlicher Lauf v955): Proben seit v952, die die Pro-Produkte bauen.
  // baut pro-de und pro-en; öffentlich gehen nur die zwei Privat-Produkte hinaus
  // 30.11.2026 (Entscheid je Eintrag, W1): Stapel-2-Proben, die die Pro-Produkte bauen oder die Pro-Vorlagen lesen; öffentlich gehen nur die zwei Privat-Produkte hinaus.
  "tests/pro-anordnung-stufe2.test.js": { grund: BESTAND, tests: [
    "[P11·pro-de] „Vollmachten“ trägt kein Regal der Auszüge mehr",
    "[P11·pro-de] der Eintrag „Auszüge und Vorlagen“ steht unter „Austausch und Überblick“ und zeigt dieselben Karten, die sich öffnen",
    "[P11·pro-de] die Suche findet jede Vorlage weiter",
    "[P14·pro-de] leeres Depot: oben keine Zeile „nicht hinterlegt“, darunter „Noch offen“ mit der richtigen Zahl",
    "[P14·pro-de] eine gefüllte Angabe steht oben und zählt nicht mehr als offen",
    "[P15·pro-de] Nachfolge: erst die Übergabe, „Im Todesfall“ danach als eigener Abschnitt",
    "[P23·pro-de] „Nicht zu benachrichtigende Personen“ steht am Ende der Gruppe, mit Hinweis",
    "[P25·pro-de] die Gruppe „Ihre persönliche Vorsorge“ trägt Satz und Ablageort der Vorsorgevollmacht",
    "[P11·pro-en] „Vollmachten“ trägt kein Regal der Auszüge mehr",
    "[P11·pro-en] der Eintrag „Extracts and templates“ steht unter „Austausch und Überblick“ und zeigt dieselben Karten, die sich öffnen",
    "[P11·pro-en] die Suche findet jede Vorlage weiter",
    "[P14·pro-en] leeres Depot: oben keine Zeile „nicht hinterlegt“, darunter „Noch offen“ mit der richtigen Zahl",
    "[P14·pro-en] eine gefüllte Angabe steht oben und zählt nicht mehr als offen",
    "[P15·pro-en] Nachfolge: erst die Übergabe, „In the event of death“ danach als eigener Abschnitt",
    "[P23·pro-en] „Nicht zu benachrichtigende Personen“ steht am Ende der Gruppe, mit Hinweis",
    "[P25·pro-en] die Gruppe „Your personal arrangements“ trägt Satz und Ablageort der Vorsorgevollmacht",
  ] },
  "tests/pro-betrieb-teilung-umzug.test.js": { grund: BESTAND, tests: [
    "[Betrieb-Teilung·Rundweg·Pro·Passwort] Pro-Kern: ein 104er-Depot speichern und mit Passwort öffnen; jeder Wert genau einmal in sektoren am Ziel",
    "[Betrieb-Teilung·Rundweg·Pro·Code] Pro-Kern: dasselbe Depot mit dem Wiederherstellungs-Code geöffnet",
    "[Betrieb-Teilung·Rundweg·Pro·Sicherung] eine Sicherung von vor dem Umzug, eingespielt in einen Kern mit offenem neuem Depot",
    "[Betrieb-Teilung·Konflikt·verschieden] Pro-Kern: der abweichende alte Wert bleibt erhalten und steht sichtbar im alten Bereich",
    "[Betrieb-Teilung·Anzeige·Pro] ein altes Depot gespeichert und wieder geöffnet: jeder der 52 Werte steht sichtbar am neuen Ort, nicht mehr am alten",
    "[Betrieb-Teilung·Anzeige·Pro·Rot-Beweis] ohne Speichern und Öffnen (kein Umzug) fehlt der Wert am neuen Ort",
    "[Betrieb-Teilung·Anzeige·Prüftext] kein Prüftext steckt in einem anderen, ein Abgleich mit includes trifft nur seinen eigenen Wert",
    "[Betrieb-Teilung·Zweiter-Rundweg·Pro] nach dem Umzug noch einmal gespeichert und geöffnet: jeder der 52 Werte steht am neuen Ort, nicht am alten",
    "[Betrieb-Teilung·Zweiter-Rundweg·Pro·Rot-Beweis] ohne Speichern und Öffnen (kein Umzug) fehlt der Wert am neuen Ort",
    "[Betrieb-Teilung·Ausgabe·Pro] der Datensatz-Export und das PDF-Modell tragen jeden der 52 Werte unter dem neuen Bereich, auch nach dem zweiten Öffnen",
    "[Betrieb-Teilung·Ausgabe·Pro·Rot-Beweis] ohne Speichern und Öffnen (kein Umzug) fehlt der Wert in Datensatz und PDF-Modell unter dem neuen Bereich",
  ] },
  "tests/pro-stufe2-b01-b02-p24.test.js": { grund: BESTAND, tests: [
    "[B01·pro-de] die Ansicht beginnt mit dem Betrieb; die persönliche Karte steht danach unter „Für Sie persönlich“",
    "[B01·pro-de] ohne persönliche Angaben fehlen Abschnitt und Kartenknopf; leere Betriebsangaben stehen als „nicht hinterlegt“ da",
    "[B01·pro-de·Wächter] die Ansicht und der Kartenknopf nennen in Pro weder „Notfall“ noch „Ausfall“",
    "[B01·pro-en] die Ansicht beginnt mit dem Betrieb; die persönliche Karte steht danach unter „For you personally“",
    "[B01·pro-en] ohne persönliche Angaben fehlen Abschnitt und Kartenknopf; leere Betriebsangaben stehen als „nicht hinterlegt“ da",
    "[B01·pro-en·Wächter] die Ansicht und der Kartenknopf nennen in Pro weder „Notfall“ noch „Ausfall“",
    "[B01·Rot-Beweis] ohne die Betriebs-Seite (alte Ansicht) fehlen Vertretung und Schlüssel; mit Pro-Titel fällt die Probe",
    "[B02·pro-de] die Fristen des Betriebs stehen in den Prüfterminen, die eigene Verfügung der Inhaberin unter „Für Sie persönlich“",
    "[B02·pro-de] eine Zeile aus einer Liste hat keinen toten „geprüft“-Knopf, und „Ansehen“ springt in ihren Bereich",
    "[B02·pro-en] die Fristen des Betriebs stehen in den Prüfterminen, die eigene Verfügung der Inhaberin unter „For you personally“",
    "[B02·pro-en] eine Zeile aus einer Liste hat keinen toten „geprüft“-Knopf, und „Ansehen“ springt in ihren Bereich",
    "[B02·Ausweis·pro-de·ohne Namen] der Personalausweis steht unter „Für Sie persönlich“ und heißt „Personalausweis“",
    "[B02·Ausweis·pro-de·mit Katalognamen] der Personalausweis steht unter „Für Sie persönlich“ und heißt „Personalausweis“",
    "[B02·Ausweis·pro-en·ohne Namen] der Personalausweis steht unter „For you personally“ und heißt „ID card“",
    "[B02·Ausweis·pro-en·mit Katalognamen] der Personalausweis steht unter „For you personally“ und heißt „ID card“",
    "[B02·Rot-Beweis·Teilung] ohne die Teilung stehen Betrieb und Verfügung in einer Liste",
    "[B02·Rot-Beweis·Marke] ohne die Marke an den Unterfeldern kennt Pro keine Frist des Betriebs",
    "[B02·Marken] jedes Datum-Unterfeld mit Marke in Pro steht in einem Pro-Bereich mit Datumstyp",
    "[B02·Titel·pro-de] kein Prüftermin-Titel eines Felds mit Frist- oder Ablauf-Marke endet mitten im Satz",
    "[B02·Titel·pro-en] kein Prüftermin-Titel eines Felds mit Frist- oder Ablauf-Marke endet mitten im Satz",
    "[Nav·pro-de] die Seitenleiste (und damit das Handy-Menü) trägt „Vertretung auf einen Blick“ direkt unter dem Einstieg, ohne „Notfall“",
    "[Nav·pro-de] der Punkt ist mit demselben Weg verdrahtet wie „Notfall“ und öffnet die Ansicht „Vertretung auf einen Blick“",
    "[Nav·pro-en] die Seitenleiste (und damit das Handy-Menü) trägt „Cover at a glance“ direkt unter dem Einstieg, ohne „Notfall“",
    "[Nav·pro-en] der Punkt ist mit demselben Weg verdrahtet wie „Notfall“ und öffnet die Ansicht „Cover at a glance“",
    "[Nav·Rot-Beweis] ohne die Bedingung im Kern fehlt der Punkt in Pro",
  ] },
  "tests/pro-e1-anlaesse.test.js": { grund: BESTAND, tests: [
    "[Pro·E1] pro-de: jeder Block der vier Anlässe trägt Leitfragen",
    "[Pro·E1] pro-de: jedes Feld mit Hinweis steht in einem Anlass",
    "[Pro·E1] pro-de: Branchenfelder bleiben im Grund-Pro und nennen ihre Bedingung",
    "[Pro·E1] pro-de: Kontakte und Registerangaben bleiben getrennt und nennen einander",
    "[Pro·E1] pro-en: jeder Block der vier Anlässe trägt Leitfragen",
    "[Pro·E1] pro-en: jedes Feld mit Hinweis steht in einem Anlass",
    "[Pro·E1] pro-en: Branchenfelder bleiben im Grund-Pro und nennen ihre Bedingung",
    "[Pro·E1] pro-en: Kontakte und Registerangaben bleiben getrennt und nennen einander",
    "[Pro·E1] pro-de: jeder Block eines Anlasses zeigt seine Überschrift und seine Leitfragen",
    "[Pro·E1] pro-en: jeder Block eines Anlasses zeigt seine Überschrift und seine Leitfragen",
    "[Pro·E1] deutsch und englisch tragen die Leitfragen in denselben Blöcken",
  ] },
  // baut pro-de und pro-en; die Tests für privat-de und privat-en laufen öffentlich weiter
  "tests/situation-blocktitel-ab-werk.test.js": { grund: BESTAND, tests: [
    "[Blocktitel] pro-de: jeder Block jeder Situation ab Werk zeigt seine Überschrift",
    "[Blocktitel] pro-en: jeder Block jeder Situation ab Werk zeigt seine Überschrift",
    "[Blocktitel] pro-de und pro-en: die Pro-Anlässe tragen ihre Block-Überschriften aus dem Modul",
  ] },
  // 28.10.2026 (Wort der Gegenlesung): baut pro-de und pro-en; öffentlich gehen nur die zwei Privat-Produkte hinaus
  "tests/testamentsform-pro-katalog.test.js": { grund: BESTAND, tests: [
    "[Testamentsform·Pro] pro-de: eine Form, die die Zeile nicht anbietet, geht nicht in den Erbschein-Auszug",
    "[Testamentsform·Pro] pro-en: eine Form, die die Zeile nicht anbietet, geht nicht in den Erbschein-Auszug",
    "[Testamentsform·Pro] pro-de: eine vorgesehene Form geht weiter in den Auszug",
  ] },
  // 01.11.2026 (Wort der Gegenlesung, öffentlicher Lauf v956): baut pro-de und pro-en; öffentlich gehen nur die zwei Privat-Produkte hinaus
  "tests/katalog-statt-anzeige-index.test.js": { grund: BESTAND, tests: [
    "[K1] liesBereich trifft den Datensatz eines ruhenden Bereichs",
    "[K1] schreibBereich trifft den Datensatz eines ruhenden Bereichs",
    "[K2] feldDefFuer und _feldDef kennen das Feld eines ruhenden Bereichs",
    "[K2] der Typ-Wächter in sektorFeldSetzen greift auch im ruhenden Bereich",
  ] },
  "tests/weckung-beim-schreiben.test.js": { grund: BESTAND, tests: [
    "[Weckung·Bestätigt] ein bestätigtes Einlesen übersteht das Zurücknehmen der Vorschau",
    "[Weckung·Bestätigt·Rot-Beweis] ohne die Weckung über die Daten fällt der Bereich mit der Vorschau weg",
    "[Weckung·Einlesen] camt.053: der ruhende Bereich steht nach dem Einlesen da, mit Wert",
    "[Weckung·Einlesen] ELSTER: der ruhende Bereich steht nach dem Einlesen da, mit Wert",
    "[Weckung·Einlesen] IPS: der ruhende Bereich steht nach dem Einlesen da, mit Wert",
    "[Weckung·Einlesen] vCard: die Werte kommen an, identity ruht in Pro nie",
    "[Weckung·Schreiben] sektorFeldSetzen weckt in derselben Sitzung",
    "[Weckung·Schreiben] kernAPI.schreibBereich weckt in derselben Sitzung",
    "[Weckung·Schreiben] ein neuer Listeneintrag weckt in derselben Sitzung",
    "[Weckung·Kennung] eine Kennung im ruhenden Bereich gilt, eine außerhalb des Katalogs bleibt unbekannt",
    "[Weckung·Gegenprobe] ein Abbruch der Vorschau nimmt die Weckung zurück und schreibt nichts",
    "[Weckung·Gegenprobe] ein leerer Wert weckt nicht",
    "[Weckung·Gegenprobe] ein Bereich außerhalb des Katalogs bleibt draußen",
    "[Weckung·Kennung] eine Kennung im ruhenden Bereich steht in „fehlend“ und verschwindet nicht",
    "[Weckung·Gegenprobe] Privat: abgewählter Bereich bleibt weggelassen, Kennung und Einlesen eingeschlossen",
    "[Weckung·Gegenprobe] Privat: der Bereichssatz der Datei bleibt, wie er ist",
    "[Weckung·Ratsche] die direkten Schreibstellen sind genau die bekannten, und die Schreibwege wecken",
    "[Weckung·Ratsche·Rot-Beweis] eine neue Schreibstelle und eine fehlende Weckung werden gemeldet",
    "[Weckung·Rot-Beweis] ohne die Weckungen bleibt der Bereich nach Einlesen und Schreiben verborgen",
    "[Weckung·Rot-Beweis] vCard: ohne den Wächter auf den Katalog kommt nichts an",
  ] },
  "tests/pro-p03-abstand.test.js": { grund: BESTAND, tests: [
    "[P03-ABSTAND·Rot] ohne Klasse oder ohne Regel fällt die Probe",
  ] },
  "tests/pro-meldungen-deckung.test.js": { grund: BESTAND, tests: [
    "[Pro·E7] pro-de: eine Gruppe für die Meldungen an alle Stellen, mit Stelle, Anlass, Gemeldet am und Zu melden bis",
    "[Pro·E7·Werterhalt] pro-de: ein eingetragenes Finanzamt steht nach dem Öffnen unverändert unter „Stelle“",
    "[Pro·E7·eine Gruppe] pro-de: kein zweites Pro-Feld erfasst eine Meldung an diese Stellen bei Vertretung, Übergabe oder Aufgabe",
    "[Pro·E7] pro-en: eine Gruppe für die Meldungen an alle Stellen, mit Stelle, Anlass, Gemeldet am und Zu melden bis",
    "[Pro·E7·Werterhalt] pro-en: ein eingetragenes Finanzamt steht nach dem Öffnen unverändert unter „Stelle“",
    "[Pro·E7·eine Gruppe] pro-en: kein zweites Pro-Feld erfasst eine Meldung an diese Stellen bei Vertretung, Übergabe oder Aufgabe",
  ] },
  // 05.11.2026 (Wort der Gegenlesung, öffentlicher Lauf v1040): öffentlich gehen nur die zwei Privat-Produkte und ohne die
  // Module der Schicht 2 hinaus; diese Proben lesen die Pro-Textsätze, bauen pro-de/pro-en oder brauchen
  // zurückgehaltene Module (BESTAND). Die Privat-Fälle derselben Dateien laufen öffentlich weiter.
  "tests/anfrage-ansicht-kennungen.test.js": { grund: BESTAND, tests: [
    "[Anfrage·Kennungen] fehlende Angaben stehen mit Namen unter „Das fehlt noch (2)“, keine Kennung im Text",
    "[Anfrage·Kennungen·Klasse] keine Nutzer-Ansicht zeigt eine Kennung bereich.feldName als Text",
  ] },
  "tests/b03-prueftermine-en-sprache.test.js": { grund: BESTAND, tests: [
    "[B03·Gegenprobe] DE-Prüftermine: deutscher Monat, tt.mm.jjjj wie Fuß und Feldwerte, Katalogname",
  ] },
  "tests/bundid-nutzerkonto.test.js": { grund: BESTAND, tests: [
    "BundID heißt Nutzerkonto, nicht Ausweis (textsatz-de-pro-modul.json)",
    "BundID heißt Nutzerkonto, nicht Ausweis (textsatz-en-pro-modul.json)",
  ] },
  "tests/datei-oeffnen-bereiche-einmal.test.js": { grund: BESTAND, tests: [
    "[Bereiche einmal·Vorbedingung] pro-de hat Bereiche, die als Ersatz mitgehen — sonst prüft die zweite Form nichts",
    "[Bereiche einmal·Rot-Beweis] ohne die fünf Bremsen öffnet pro-de seine eigene Datei mit doppelten Bereichen",
  ] },
  "tests/eintragszeilen-beschriftung-ueber-wert.test.js": { grund: BESTAND, tests: [
    "[Eintragszeile·Bildschirm] Kern pro-de: jede Beschriftung steht über ihrem Wert, ohne Doppelpunkt und Trennpunkt",
    "[Eintragszeile·Text] die Teile ergeben zum Text verbunden genau die Zusammenfassung (privat-de und pro-de)",
  ] },
  "tests/erstellt-mit-und-powered-by.test.js": { grund: BESTAND, tests: [
    "[Erstellt mit·Wortlaut] DE und EN ohne „Software“, mit {urheberin}",
    "[Erstellt mit·Wortlaut·Rot-Beweis] der frühere Satz mit „der Software“ wird gemeldet",
  ] },
  "tests/feld-hinweis-aufklapper.test.js": { grund: BESTAND, tests: [
    "[Hinweis·Aufklapper·pro-de] jedes Feld mit der Eigenschaft teilt sich zeichengleich und zeichnet den Aufklapper",
    "[Hinweis·Aufklapper·pro-en] jedes Feld mit der Eigenschaft teilt sich zeichengleich und zeichnet den Aufklapper",
  ] },
  "tests/forschungsentscheidungen-und-datenspende-tod.test.js": { grund: BESTAND, tests: [
    "[U2-ADR-518·Texte] jede Kennung in DE und EN; Pro liest dieselben Texte wie Privat",
  ] },
  "tests/geheimnis-felder-nur-ort.test.js": { grund: BESTAND, tests: [
    "Geheimnis-Felder nennen nur den Ort (textsatz-de-pro-modul.json / textsatz-en-pro-modul.json)",
    "Seed-Phrase: das ⓘ sagt „nie die Wörter selbst“ (Befund 01.11.2026)",
  ] },
  "tests/geweckte-bereiche-beschriftet-alle.test.js": { grund: BESTAND, tests: [
    "[Geweckt·alle·Rot-Beweis] mit Beschriftung nur über die Anzeige fällt pro-de durch",
  ] },
  "tests/lese-app-module-ohne-wahl.test.js": { grund: BESTAND, tests: [
    "[Ohne-Wahl·Gegenprobe·ab Werk] Module, die nach Inhalt ab Werk sind, wirken weiter und stehen nicht in der Zeile",
  ] },
  "tests/merkzeichen-rf-ermaessigung.test.js": { grund: BESTAND, tests: [
    "RF heißt Ermäßigung, nicht Befreiung (textsatz-de-pro-modul.json)",
    "RF heißt Ermäßigung, nicht Befreiung (textsatz-en-pro-modul.json)",
  ] },
  "tests/mit-modul/dialog-ohne-inhalt-browser.test.js": { grund: BESTAND, tests: [
    "[Dialog·ohne Inhalt·Browser] in keinem der vier Produkte öffnet ein sichtbarer Link einen Dialog ohne Inhalt",
  ] },
  "tests/passwort-zwei-schritte.test.js": { grund: BESTAND, tests: [
    "[S2·kein Zurücksetzen] wo das Passwort entsteht, sagt der Satz in allen vier Textsätzen, dass niemand es für Sie zurückholt",
  ] },
  "tests/sub-depot-verlauf-sichtbar.test.js": { grund: BESTAND, tests: [
    "[Sub·Verlauf] pro-de: die Karte trägt den Verlauf, die neuesten zuerst, mit Datum und handelnder Person",
    "[Sub·Verlauf·archiviert] pro-de: auch die Karte eines abgegebenen Sub-Depots trägt den Verlauf, mit Empfänger",
    "[Sub·Verlauf·unbekannt] pro-de: ein unbekannter Vorgang zeigt einen neutralen Text, nie seine Kennung",
    "[Herausgegeben·aus Sub-Depots] pro-de: nur die zwei hinausgehenden Vorgänge, nur lesend, ohne Eintrag im Protokoll",
  ] },
  "tests/sub-depot-wortliste.test.js": { grund: BESTAND, tests: [
    "[Sub-Depot·Wortliste] kein Text in Privat oder Pro sagt noch „einhängen“ oder „versiegeln“ (EN „mount“, „seal“)",
  ] },
  "tests/subkontext-anrede.test.js": { grund: BESTAND, tests: [
    "[Sub-Anrede·Module] keine Einführung spricht im Sub-Kontext an, DE, EN, Pro DE und Pro EN",
  ] },
  "tests/pv-baustein-unter-der-frage.test.js": { grund: BESTAND, tests: [
    "[PV·Baustein] keine Frage des Assistenten trägt die Ziffer im Text, in keiner Sprache und keinem Produkt",
  ] },
  // 30.11.2026 (Wort der Gegenlesung je Eintrag): der pro-en-Fall baut ein Pro-Produkt; die übrigen Fälle laufen öffentlich weiter.
  "tests/datum-eine-regel-je-sprache.test.js": { grund: BESTAND, tests: [
    "[M-DATUM-EN-FUSS] pro-en: Fuß, PDF-Fuß, Prüftermine und Datumsfeld zeigen dieselbe Datumsform",
  ] },
  // 30.11.2026 (Wort der Gegenlesung je Eintrag): der Bank-Auszug baut pro-de; die übrigen Rundweg-Tests laufen öffentlich weiter.
  "tests/dokumentmodul-datensatz-rundweg.test.js": { grund: BESTAND, tests: [
    "[Rundweg·echt] Bank-Auszug (Pro): die Konten kommen über _zeilen als Zeilen in Depot B an",
    "[Rundweg·echt] Bank-Auszug (Pro): zwei Konten bei derselben Bank mit derselben Person kommen als zwei an",
  ] },
  // 01.12.2026 (Entscheid je Eintrag): der echte Weg legt ein pro-de-Depot an; die übrigen Fälle laufen öffentlich im Privat-Produkt weiter.
  "tests/mitschrift-ersatz-leer-traegt-definition.test.js": { grund: BESTAND, tests: [
    "[Mitschrift·Ersatz leer] echter Weg: Pro-Datei mit Wert, im Privat-Produkt gesichert, trägt die Definition",
  ] },
  // 01.12.2026 (Entscheid je Eintrag): die Pro-Fälle konfektionieren ein Pro-Produkt; der Privat-Fall läuft öffentlich weiter.
  "tests/lese-app-ersetzte-bereiche.test.js": { grund: BESTAND, tests: [
    "[Lese-App·Ersetzt·pro-de] die Mitschrift trägt die ersetzte Menge, die Lese-App zeigt identity und die Pro-Bereiche",
    "[Lese-App·Ersetzt·pro-en] die Mitschrift trägt die ersetzte Menge, die Lese-App zeigt identity und die Pro-Bereiche",
    "[Lese-App·Ersetzt] ein Bereich mit Wert bleibt sichtbar: ein Pro-Depot mit Tierwert zeigt Tiere",
    "[Lese-App·Ersetzt] ein Wert ohne Feld der Definition hält den Bereich sichtbar",
    "[Lese-App·Ersetzt] eine Altdatei ohne die Angabe zeigt alle Bereiche; fremde Kennungen blenden nichts aus",
    "[Lese-App·Ersetzt·Rot-Beweis] ohne die Ruhe-Prüfung stehen die zwölf privaten Bereiche wieder in der Seitenleiste",
  ] },
  // 01.12.2026 (Entscheid je Eintrag): die Pro-Fälle konfektionieren ein Pro-Produkt; die zwei Privat-Fälle laufen öffentlich weiter.
  "tests/lese-app-sprache-seitenleiste.test.js": { grund: BESTAND, tests: [
    "[Lese-App·Sprache·pro-en] Seitenleiste und Seitenkopf nennen jeden Bereich gleich, Kern-Bereiche in der Sprache des Depots; lang folgt",
    "[Lese-App·Sprache·pro-de] Seitenleiste und Seitenkopf nennen jeden Bereich gleich, Kern-Bereiche in der Sprache des Depots; lang folgt",
    "[Lese-App·Sprache·Rot-Beweis] mit der alten Zeile (roh s.label) nennt die Seitenleiste in pro-en „Identität & Person“",
  ] },
  // 01.12.2026 (Entscheid je Eintrag): der pro-en-Fall und der Rot-Beweis konfektionieren ein Pro-Produkt; die Privat-Fälle laufen öffentlich weiter.
  "tests/lese-app-anlass-sprache.test.js": { grund: BESTAND, tests: [
    "[Lese-App·Anlass·Sprache·pro-en] Feld- und Bereichsnamen der Anlass-Seiten englisch",
    "[Lese-App·Anlass·Sprache·Rot-Beweis] mit der alten Zeile (roh qF.label, qS.label) trägt pro-en wieder „Vorname“",
  ] },
};

function istOeffentlich(repo = REPO) {
  return !fs.existsSync(path.join(repo, MARKE));
}

/* Jeder gelistete Name muss als Test angemeldet werden (05.10.2026, Befund ZUSCHNITT-TESTS-GIT-GESCHICHTE). Ein umbenannter
   Test fiel sonst still aus der Liste: faktenbasis-erzeugen trug einen Namen, den es nicht mehr gab, und der neue Test lief
   öffentlich rot. Geprüft wird am Ende der Datei, nachdem alle Tests angemeldet sind, auch zusammengesetzte Namen. */
function nichtAngemeldet(eintrag, gesehen) {
  return ((eintrag && eintrag.tests) || []).map((t) => (Array.isArray(t) ? t[0] : t)).filter((n) => !gesehen.has(n));
}

function testMitPrivat(datei, { repo = REPO, nodeTest, nachher } = {}) {
  // Mit eingespeistem nodeTest (Proben am Helfer selbst) prüft nur, wer `nachher` ausdrücklich mitgibt.
  if (nachher === undefined) nachher = nodeTest ? null : require('node:test').after;
  if (!nodeTest) nodeTest = require('node:test').test;
  const rel = path.relative(repo, datei).split(path.sep).join('/');
  const eintrag = NUR_PRIVAT[rel];
  const oeffentlich = istOeffentlich(repo);
  const gesehen = new Set();
  if (eintrag && nachher) {
    nachher(() => {
      const fehlt = nichtAngemeldet(eintrag, gesehen);
      if (fehlt.length) throw new Error('tests/helfer/nur-privat.js nennt für ' + rel + ' Tests, die es nicht gibt (umbenannt?): ' + fehlt.join(' | '));
    });
  }
  const huelle = (name, ...rest) => {
    gesehen.add(name);
    // Ein Test steht als Name (Grund des Eintrags) oder als [Name, Grund], wenn er einen eigenen Grund hat.
    const treffer = eintrag && eintrag.tests.find((t) => (Array.isArray(t) ? t[0] : t) === name);
    if (treffer && oeffentlich) {
      const fn = rest.pop();
      const opt = rest[0] && typeof rest[0] === 'object' ? rest[0] : {};
      return nodeTest(name, { ...opt, skip: 'läuft nur im privaten Repo: ' + (Array.isArray(treffer) ? treffer[1] : eintrag.grund) }, fn);
    }
    return nodeTest(name, ...rest);
  };
  return Object.assign(huelle, nodeTest);
}

module.exports = { testMitPrivat, nichtAngemeldet, istOeffentlich, NUR_PRIVAT, DECKEL, MARKE, GIT, BESTAND, ZUSCHNITT, VORLAGEN };
