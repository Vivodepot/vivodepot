# U2-ADR-027: Sicherheit Block B — Passphrase-Stärke-Rückmeldung (hinweisend), Zwang/Empfehlung offen

**Status:** Akzeptiert (gebaut, hinweisend/nicht-blockierend; B2-Entscheidung Zwang-vs.-Empfehlung offen — Produktentscheidung)
**Datum:** 19.06.2026
**Kategorie:** SICHERHEIT, UX
**Grundlage:** Mängelliste aus dem internen Abgleich der Krypto-Durchsicht vom 23.05.2026 (Stand 19.06., nicht veröffentlicht), Befund 1.7 (keine Passwort-Stärke-Rückmeldung).
**Drei-Anker:**
- **Code-Stelle:** `vivodepot.html` — `passwortStaerke`/`PW_BLOCKLISTE`/`pwGrundFehler`/`pwStaerkeAnzeigeVerdrahten` (nach `modalPwFelderVerdrahten`); `STRINGS.pwStaerke*`; eingehängt in `_depotIdentitaetUndPasswortAbfragen` (Feld `id-pw`) und `flowPasswortSetzen` (Feld `pw-neu`); CSS `.pw-staerke` (neben `.feld-inline-fehler`).
- **Sprint-Commit:** dieser Bau (Sicherheits-Kette Block B).
- **ADR-Bezug:** dieser ADR (U2-ADR-027).

**Status heute:** gilt — Beleg `tests/sicherheit-block-b.test.js#B-Negativ-5`; Zwang-vs.-Empfehlung
ist seit 08.10.2026 entschieden: Vorschlag vorbelegt, eigenes Passwort mindestens 12 Zeichen (Nachtrag unten).

---

## Kontext

Die interne Krypto-Durchsicht (Befund 1.7) bemängelt, dass beim Setzen eines Depot-Passworts keine
Stärke-Rückmeldung erscheint — nur die harte Mindestlänge 8. Für die Zielgruppe (oft ältere
Menschen, die ihr Depot selbst absichern) ist eine ruhige, verständliche Rückmeldung wertvoll,
ohne sie zu bevormunden oder im Panik-Moment auszusperren.

## Entscheidung — was gebaut wurde

Eine **heuristische, rein hinweisende** Stärke-Einschätzung, **ohne externe Bibliothek und ohne
Netz** (passt zur Offline-/Single-File-Linie):

- `passwortStaerke(pw)` → `{ stufe: 'schwach'|'mittel'|'stark', bekannt }`. Bewertet **Länge**
  (≥8/≥12/≥16) und **Zeichenklassen-Vielfalt** (Klein-/Großbuchstaben/Ziffern/Sonderzeichen).
  **Zwei harte Untergrenzen** drücken IMMER auf „schwach" und werden vom Balken nie belohnt:
  (1) Länge < 8; (2) **bekannt/trivial** — eingebettete Blockliste der verbreitetsten DE/EN-
  Passwörter (`PW_BLOCKLISTE`, ~80 Einträge, lowercased), reine Ziffernfolgen (`12345678`) und
  ein einziges wiederholtes Zeichen (`aaaaaaaa`).
- **Sichtbare Rückmeldung** unter dem Passwortfeld (`pwStaerkeAnzeigeVerdrahten`, `aria-live=polite`):
  ein dezenter Drei-Segment-Balken + Text „Passwort-Stärke: schwach/mittel/stark", in ruhiger,
  nicht-bevormundender Sprache; bei Blocklisten-Treffern ein sanfter Hinweis. Live beim Tippen.
- **Beide** Passwort-Eintritte verdrahtet: Depot-Anlegen (`id-pw`) und das namenslose
  Passwort-Setzen aus der Vorschau (`pw-neu`).
- **Marken-/Funktionsfarben unverändert:** nur vorhandene Tokens (`--line` neutral, `--warning`
  Bernstein, `--success` Grün) — keine neue Farbe eingeführt.

### Getrennte harte Schranke (Anti-Regression)
Die Mindestlänge-8 wurde aus den zwei Modalen in **eine** Funktion `pwGrundFehler(pw)` gezogen
(liefert `'pwSetzenLeer'` / `'pwMin8Fehler'` / `null`). Beide `onPrimaer`-Handler rufen sie — die
hinweisende Stärke ersetzt die **Pflichtprüfung nie**. Das macht die Schranke außerdem unit-testbar.

## B2-STOPP — Zwang vs. Empfehlung (Produktentscheidung)

Auftragsgemäß wurde die Rückmeldung **nicht-blockierend** gebaut: sie zeigt die Stärke, **verhindert
das Setzen aber nicht** (über die bestehende Mindestlänge-8 hinaus). Offen ist die Entscheidung, ob
eine Mindest-Stärke **erzwungen** oder nur **empfohlen** wird.

**Konsequenz für die Zielgruppe (ein Satz je Richtung):**
- **Zwang** (schwache PW werden abgelehnt): mehr Sicherheit im Schnitt, **aber** echtes Aussperr-/
  Frust-Risiko gerade bei älteren Nutzern, die sich ein „starkes" Passwort schwer merken — und das
  Depot ist nicht wiederherstellbar.
- **Empfehlung** (nur Hinweis, Setzen bleibt frei): niedrigschwellig und würdevoll, **aber**
  schwache Passwörter bleiben möglich.

Bis zur Antwort bleibt es bei **Empfehlung** (Anzeige ja, Blockade nein).

## Wortlaut (nicht das verbatim-geschützte Zitat-Set nach U2-ADR-025)

Die Hinweis-Texte (`pwStaerkeLabel/-Schwach/-Mittel/-Stark/-Tipp/-Bekannt`) sind **mein** Vorschlag,
ruhig und knapp gehalten; sie gehören NICHT zum Verbatim-geschützten Haftungs-Set (U2-ADR-025) und
dürfen jederzeit angepasst werden.

## Konsequenzen
- Stärke-Rückmeldung sichtbar an beiden Passwort-Eintritten; rein hinweisend.
- **Krypto unberührt:** VdCrypto-Block-Pin `8d31c678…` unverändert (nur STRINGS/UI/CSS + zwei
  reine Helfer außerhalb des Blocks). Block-Integrität 2/0. Suite **919/0/1** (1 FHIR-Skip).
  Neuer Voll-SHA in `vivodepot.html.sha256`.
- **Offen:** Zwang-vs.-Empfehlung (B2) — Produktentscheidung; bei „Zwang" Folge-Commit (Schwelle
  an `pwGrundFehler` andocken).

## Implementations-Verweis
Tests: neu `sicherheit-block-b.test.js` (5 Negativ-Tests, Muster „Angriff konstruieren → scheitert":
12345678→schwach, passwort/password→Blockliste, starke Passphrase→stark, Mindestlänge-8 weiter
erzwungen + kurzes-aber-reiches PW bleibt schwach, sichtbare DOM-Rückmeldung). Test-Infrastruktur:
`load-kern.js` EXPORT_HOOK um die drei Block-B-Helfer ergänzt.

## Konformität

```konformitaet
aussage:   Die Stärke-Rückmeldung wird sichtbar in den DOM geschrieben (aria-live, nicht still) —
           die beiden harten Untergrenzen (Länge unter PW_MIN_EIGEN, Blockliste/Trivialfolge) drücken die
           Bewertung immer auf „schwach".
zustand:   prüfbar
pruefung:  tests/sicherheit-block-b.test.js#B-Negativ-5: die Stärke-Anzeige wird sichtbar in den DOM geschrieben (nicht still)
quelle:    invariante
```

*Bindung nachgetragen 05.08.2026 (ADR-Konformitäts-Wächter, Tranche 1).*

## Nachtrag 04.10.2026

Die Mängelliste vom 19.06. ist der interne Abgleich der Krypto-Durchsicht vom 23.05.2026 gegen
den damaligen Code. Frühere Fassungen dieses ADR nannten sie ohne den Hinweis „intern“; die
Benennung ist korrigiert. An Befund und Entscheidung ändert sich nichts.

## Nachtrag 08.10.2026 — Mindestlänge 12 für das eigene Passwort

Die Geschäftsführung hat am 08.10.2026 die offene B2-Frage entschieden. Der Vorschlag aus sechs
Wörtern (U2-ADR-463) steht beim Setzen schon im Feld. Wer ein eigenes Passwort wählt, braucht
mindestens 12 Zeichen statt 8 (Konstante `PW_MIN_EIGEN`, Schranke `pwGrundFehler`, Texte
`pwMinFehler`/`pwMinHinweis` in Deutsch und Englisch). Die Stärke-Anzeige zieht ihre harte
Untergrenze mit. So nennt sie nie „mittel“ für ein Passwort, das sich nicht setzen lässt.

Die Regel gilt nur beim Setzen und Ändern: Anlegen, Setzen aus der Vorschau, Wechseln, neues
Passwort nach dem Wiederherstellungs-Code und das Ändern im Sub-Depot. Das Öffnen prüft keine
Länge. Ein Depot, dessen Passwort aus einer früheren Fassung kürzer ist, öffnet weiter.
Dieselbe Untergrenze gilt für das Fach-Passwort eines Kreises (U2-ADR-156). Es öffnet einen weiteren
Schlüssel in derselben Datei; mit 8 Zeichen bliebe es der schwächste Zugang zur eigenen Datei
(Entscheidung der Geschäftsführung, 08.10.2026). Auch hier gilt die Regel nur beim Einrichten; ein
Fach aus einer früheren Fassung öffnet weiter. Passwörter für Dateien, die das Depot verlassen
(Empfänger-Datei, QR), behalten vorerst ihre eigene Untergrenze `EMPFAENGER_PW_MIN`.

```konformitaet
aussage:   Jeder Weg, der ein neues eigenes Passwort liest, geht durch pwGrundFehler, und die
           Mindestlänge ist 12.
zustand:   geprüft
pruefung:  tests/passwort-min12.test.js#[PW-12·Klasse] jeder Weg, der ein neues eigenes Passwort liest, geht durch pwGrundFehler
quelle:    invariante
```

```konformitaet
aussage:   Ein Depot mit kürzerem Passwort aus einer früheren Fassung öffnet weiter; der Lade-Weg
           prüft keine Länge.
zustand:   geprüft
pruefung:  tests/passwort-min12.test.js#[PW-12·Öffnen] ein Depot mit 8-Zeichen-Passwort aus einer früheren Fassung öffnet weiter
quelle:    invariante
```

```konformitaet
aussage:   Das Fach-Passwort eines Kreises hat dieselbe Untergrenze wie das eigene Passwort; ein Fach
           mit kürzerem Passwort aus einer früheren Fassung öffnet weiter.
zustand:   geprüft
pruefung:  tests/passwort-min12.test.js#[PW-12·Fach·Öffnen] ein Fach mit 8-Zeichen-Passwort aus einer früheren Fassung öffnet weiter
quelle:    invariante
```

## Nachtrag 31.10.2026 — die Stärke-Texte

Die Hinweise der Stärke-Anzeige sind kürzer und nennen die Wahl. Deutsch: „Sicherer sind die sechs Wörter oder 16 Zeichen
mit Zahlen und Sonderzeichen.“ (`pwStaerkeTipp`), „Dieses Passwort ist weit verbreitet.“ (`pwStaerkeBekannt`) und, nur
wenn ein Umlaut, ß oder € getippt ist, „Umlaute, ß und € besser weglassen.“ (`pwStaerkeUmlaute`). Englisch entsprechend.
Die Begründung zu den Umlauten steht in der Hilfe „Depot und Passwort“ (U2-ADR-463, Nachtrag 31.10.2026). Die Balken
nutzen nur die Zustands-Tokens, ohne Gold. Schranken und Bewertung ändern sich nicht.

## Nachtrag 26.11.2026 — kein Ratschlag zur Stärke

Der Ratschlag `pwStaerkeTipp` entfällt an allen Feldern mit Stärke-Anzeige (Anlegen, beide Wege des Passwortwechsels, drei Freigaben im
Kreis). Neben „mindestens 12 Zeichen“ wirkte ein zweiter Richtwert wie eine zweite Regel, und die sechs Wörter
kennt an dieser Stelle niemand. Beim Tippen steht „Passwort-Stärke: schwach/mittel/stark“; die Warnungen zu weit verbreiteten
Passwörtern (`pwStaerkeBekannt`) und zu Umlauten (`pwStaerkeUmlaute`) bleiben. Schranken und Bewertung ändern sich nicht;
die Anzeige hängt an einer Stelle (`pwStaerkeAnzeigeVerdrahten`).
Probe: `tests/anlegen-passwort-festlegen.test.js` ([Festlegen·Kein Tipp·Texte], [Festlegen·Kein Tipp]).

## Nachtrag 24.12.2026 — die Wörter stehen in Modulen

Die verbreiteten Passwörter stehen nicht mehr im Kern, sondern im Inhalts-Modul `common-passwords`; die kürzere Liste für Schlüsseldateien
(Aussteller, „Schlüssel teilen“) steht in `tools/key-file-passwords-modul.json`, das die Rezepte beider Seiten nennen. Die Regeln bleiben im Kern.
Ohne Liste gilt kein eigenes Passwort als „stark“, und der Bau bricht ab; der Vorschlag aus sechs Wörtern zählt weiter als „stark“. Das Öffnen
prüft nichts davon. Der Eintrag `computerDevices` heißt wieder `computer`. Proben: `tests/sicherheit-block-b.test.js` (B-Negativ-6),
`tests/passwort-min12.test.js` ([PW-12·Liste]).
