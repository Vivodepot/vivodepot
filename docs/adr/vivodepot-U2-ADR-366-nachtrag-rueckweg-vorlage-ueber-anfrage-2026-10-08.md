# U2-ADR-366-Nachtrag — Der Rückweg einer Vorlage läuft über die Anfrage, und nur die geprüfte Stelle erreicht ihre eigenen Felder

**Status:** Angenommen (08.10.2026, Krypto-Wort der Gegenlesung vor dem Bau, Bau-Entscheidung der Geschäftsführung) · Nachschärfungen 09.10.2026 (be5b72d2c, 0d2fefcac)
**Datum:** 2026-10-08
**Bezug:** U2-ADR-366 (Teil 1: Antwort auf ein benanntes Template; Teil 2 Orchestrierung, bis heute nicht gebaut) · U2-ADR-449
(Antwort als JWE) · U2-ADR-152 §5 (Zertifikatskette der Anfrage) · U2-ADR-040 (Template-Signatur)
**Linie:** U2

**Status heute:** gilt. Die Belege stehen im `konformitaet`-Block unten.

---

## Anlass

Eine Einrichtung baut im Studio eine Vorlage (etwa einen Aufnahmebogen). Die Person importiert sie mit dem Anbieter-Zertifikat
und füllt die Felder `tpl_…` in ihrem Depot aus. Zurück ging bisher nur ein PDF über „Dokument erzeugen“. U2-ADR-366 Teil 1 hatte
die Bindung „Antwort auf genau diese Vorlage“ gebaut (`antwortAufTemplateErzeugen`), aber ohne Aufrufer. Teil 2 blieb offene
Richtung. Weg zum Nachsehen am Stand vor diesem Nachtrag: `grep -n "antwortAufTemplateErzeugen(" vivodepot.html`.

Beim Bau gefunden, Befund **ANFRAGE-VORLAGENFELD-ANBIETERUEBERGREIFEND** (MITTEL): `kennungPruefen` löste die interne Form
`bereich.tpl_…` für **jede** Anfrage auf, auch eine unsignierte. Stelle A bekam damit den Wert aus der Vorlage von Stelle B.
Schon das Fehlen in `unbekannt` verriet, dass die Person eine Vorlage von B hat.

## Entscheidung

1. **Der Rückweg ist die Antwort auf die Anfrage der Einrichtung.** Kein neues Protokoll und keine neue Krypto: Signatur der
   Anfrage (U2-ADR-152), JWE-Hülle, AAD und Schlüsselwege nach U2-ADR-449. Die Anfrage darf Felder ihrer Vorlage nennen, als
   `bereich.<anbieterId>:tpl_…` oder intern `bereich.tpl_…`. Kein Vermittler: Die Person gibt die Datei selbst weiter.
2. **Eine einzige Prüffunktion** (`anfrageVorlagenfeldPruefen`) entscheidet für jedes `tpl_`-Feld und jede Anbieter-Kennung
   einer Anfrage. Sie löst nur auf, wenn
   - die Stelle aus `anfrageSignaturPruefen` mit `geprueft === true` kommt; eine Anfrage ohne Zertifikat (Variante A) löst nie
     ein Vorlagenfeld auf,
   - eine Anbieter-Kennung genau diese Stelle nennt,
   - die Felddefinition dieser Stelle gehört (`feldDefinitionen[].anbieterId`),
   - und eine Vorlage dieser Stelle das Feld führt, nicht widerrufen ist und ihr Beleg sich im selben Aufruf nachrechnen lässt
     (`anfragePruefenMitVorlagen`: `verifiziereTemplateKette`). Der Anbieter kommt dabei aus dem signierten Zertifikat, die
     Feld-Kennung aus dem signierten Template. Es zählt nur eine gültige Kette (`gueltig === true`): Ein abgelaufenes oder widerrufenes
     Anbieter-Zertifikat löst nichts auf, auch nicht über die Schonfrist der Kette. Das Feld `beleg`, `anbieterId` oder `feldIds` des Eintrags entscheidet nichts.
3. **Das Prüfergebnis entsteht im selben Aufruf aus demselben Umschlag wie der Datensatz** (`anfrageAntwortDatensatzGeprueft`).
   Der gemerkte Eintrag hebt den signierten Umschlag auf (`eintrag.umschlag`), und beim Herausgeben wird frisch geprüft. Das Flag
   `eintrag.geprueft` öffnet nichts. Der Weg ohne Umschlag (`anfrageAntwortDatensatz`) löst nie ein Vorlagenfeld auf.
4. **Kein Orakel.** Alles, was nicht auflöst, wird eine Zeile `{ kennung, grund: 'unbekannt' }`, byte-gleich mit einer Kennung,
   die es nicht gibt.
5. **Die Bindung reist mit.** Je beantworteter Vorlage steht im verschlüsselten Datensatz ein Block `antwortAuf` aus
   `antwortAufTemplateErzeugen`, mit den vier Zuständen Wert, leer, unbekannt und zurückgehalten. Freigegeben ist, was die
   Auswahl der Person durchgelassen hat. Der Block besteht `antwortPasstZuTemplate` („genau diese Schlüssel“), sonst geht er
   nicht mit.
6. **Die Einrichtung liest ihre Kennung zurück**, nicht die interne. Ein Feld, das sie in zwei Formen fragt, bekommt zwei Zeilen.
7. **Gesperrt wird nur, was einer Stelle gehört.** Ein Feld im Namensraum `tpl_…` ist nicht immer das Feld einer Stelle: eine eigene Felddefinition (U2-ADR-037) in einem angedockten Bereich trägt denselben Namensraum, aber keine `anbieterId`. Eine Anfrage fragt sie wie jedes andere Feld ab, auch unsigniert (Fünferprobe Baukasten-Kombination). Als Feld einer Stelle gilt dagegen:
   - eine Felddefinition mit `anbieterId` (gesetzt beim Import einer Vorlage, `_templateFeldZuModell`),
   - eine Kennung mit Anbieter-Präfix,
   - ein Feld, das irgendeine importierte Vorlage in `feldIds` führt, mit oder ohne `anbieterId` (fail-closed). `anbieterId` an der Felddefinition gibt es erst seit dem 20.08.2026, `importierteVorlagen` seit dem 11.08.2026; ein Vorlagenfeld aus der Zeit dazwischen trüge keine `anbieterId` und wäre sonst ohne Prüfung abfragbar. `feldIds` trägt keinen Bereich, der Abgleich läuft über die Feld-Kennung und kann deshalb zu viel sperren: ein gleichnamiges Feld in einem anderen Bereich wird dann ebenfalls zu `unbekannt`.

   Alles, was keines der drei erfüllt, geht den normalen Weg: es löst auf oder bleibt `unbekannt`. Was gesperrt ist, ist byte-gleich mit `unbekannt` (Punkt 4), die Antwort verrät also nichts. Das Verhalten für Felder einer Stelle (Punkte 2 bis 4) bleibt unverändert. Ausgeliefert wurde erst ab v1.0 (24.09.2026), also nach Einführung von `anbieterId`; ein ausgelieferter Bestand ohne `anbieterId` ist nicht bekannt. Die dritte Bedingung ist deshalb vorbeugend.

Fundstelle: `vivodepot.html:55056-55069` (`anfrageVorlagenfeldPruefen`, Konstante `einerStelle`).

## Was dieser Nachtrag nicht tut

- Die Antwort ohne vorherige Anfrage (die Vorlage selbst als Anfrage) gehört nicht dazu.
- Der Rückweg bestätigt keine Identität. Der Absender ist eine Angabe der Person (U2-ADR-437). Wer sich gegenüber der
  Einrichtung ausweisen muss, tut das auf deren Weg (vor Ort, per Post, über ein bestehendes Konto). Eine Wallet oder eID
  kommt höchstens optional dazu, nie als einziger Weg (Grundsatz „niemand zurückgelassen“, 08.10.2026).
- „Anfrage zu Ihrer Vorlage“ im Studio folgt als eigener Schritt.
- Register-Felder einer Vorlage an die vorhandenen Depot-Felder zu binden ist Baustein 1b des Übergabe-Plans.
- Zwei Vorlagen verschiedener Stellen mit gleich benanntem Feld teilen sich heute denselben Platz im Depot (`tpl_<slug>`). Die
  Prüfung oben verhindert, dass eine Stelle über die Vorlage einer anderen fragt. Den gemeinsamen Platz selbst löst sie nicht
  auf. Das ist ein Folgeposten.
  **Gelöst am 24.12.2026**, siehe den Nachtrag unten.

## Nachtrag 13.12.2026 — Ablauf und Widerruf im Bestand

Eine Vorlage, die im Depot liegt, wird nach dem Ablauf ihres Zertifikats weiter beantwortet (U2-ADR-186; Regel in U2-ADR-499, Nachtrag
13.12.2026). Nach einem Widerruf wird sie nur beantwortet, wenn ihre Fassung in `PRUEFVERMERK_BESTAND` steht. Die fragende Stelle muss
ihre Anfrage mit einem heute gültigen Zertifikat signieren.

## Nachtrag 24.12.2026 — Zwei Stellen mit derselben Kennung

**Befund.** Die Kennung einer Stelle entsteht aus Name und Land. Zwei gleichnamige Stellen konnten dieselbe `anbieterId` tragen, jede mit eigenem Schlüssel
und gültigem Zertifikat. Die Prüfung verglich die Kennung.

**Festgelegt.**
1. **Im Depot entscheidet der Schlüssel.** Verglichen wird der Fingerabdruck (RFC 7638) aus dem geprüften Zertifikat der Anfrage mit dem aus dem
   nachgerechneten Beleg der Vorlage, nie ein Feld des Depots und nie ein Name. Dasselbe gilt, wenn ein Modul ein anderes ersetzt.
2. **Jede Stelle bekommt beim Einlesen eigene Felder, einen eigenen Eintrag und eigene Codelisten.** Ein Feld, das Vorlagen zweier Schlüssel führen, ist für
   beide gesperrt.
3. **Ein neuer Schlüssel derselben Stelle** gilt, wenn ihr neues Zertifikat den früheren nennt (`credentialSubject.earlierKeys`). Das schreibt nur die
   Ausgabe aus ihrem Verzeichnis, nie aus einem Antrag. Ein widerrufener Schlüssel zählt nicht. Darum bekommt ein neuer Schlüssel aus einer Vorlage mit
   widerrufenem Schlüssel nichts, auch wenn ihre Fassung in `PRUEFVERMERK_BESTAND` steht; für die Person bleibt sie im Depot nutzbar.
4. **Kein Orakel:** Gesperrtes ist byte-gleich mit `unbekannt` (Punkt 4 der Entscheidung).
5. **Die Ausgabe vergibt keine Kennung zweimal**, auf keinem Weg: Aussteller (einzeln und Stapel), die Werkzeuge der Befehlszeile und der Dienst für
   Herausgeber. Sie führt dafür ein Verzeichnis der Stellen (Kennung, Name, Fingerabdrücke) und vergleicht in der Form, die das Depot aus einer Kennung
   bildet. Derselbe Schlüssel ist eine Verlängerung, ein neuer braucht die ausdrückliche Bestätigung. Ohne Verzeichnis wird nichts ausgestellt.
6. **Das Studio** nimmt den Ort in eine neue Kennung auf, wenn er nicht schon im Namen steht. Eine vergebene Kennung ändert sich nicht.
7. **Eine Vorlage, deren Beleg sich nicht nachrechnen lässt, bleibt bei der Stelle, die sie gebracht hat.** Das gilt für einen Eintrag ohne Beleg oder mit
   ungültigem Beleg und für ein Feld, das kein Eintrag führt. Jede geprüfte Vorlage steht daneben, auch eine neue Fassung derselben Stelle: Nichts wird
   ersetzt, die eingetragenen Inhalte bleiben im Depot sichtbar, und keine Anfrage erreicht sie. Der Eintrag nennt seit diesem Nachtrag auch die Felder
   einer Situation (`situationFieldIds`), damit eine neue Fassung sie wiederfindet.
8. **Die Arten des Hauses** (`vivodepot/…`) nimmt kein Antrag und keine Anfrage an, unabhängig von der Schreibweise. Geprüft wird mit derselben Funktion wie
   die Kennung des Hauses. Ein Buchstabe einer anderen Schrift zählt nur, wenn er dem lateinischen an derselben Stelle ähnlich sieht (Unicode UTS 39,
   confusables). Ein Name in griechischer, kyrillischer, georgischer oder arabischer Schrift geht darum durch, auch ohne Vorsatz.

```yaml
konformitaet:
  - aussage: >-
      Eine geprüfte Anfrage der Eigentümerin bekommt die Werte ihrer Vorlagenfelder in beiden Kennungsformen und einen Block
      antwortAuf mit den vier Zuständen.
    zustand: erfuellt
    herkunft: U2-ADR-366-Nachtrag (08.10.2026)
    pruefung:
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·P1] die eigene Vorlage wird beantwortet, in beiden Formen, mit antwortAuf"
  - aussage: >-
      Die Vorlage einer anderen Stelle, eine unsignierte Anfrage, ein Flag ohne Umschlag und eine Vorlage ohne Beleg lösen nichts auf;
      fremde und fehlende Vorlage ergeben byte-gleiche Zeilen. Eine eigene Vorlage im Depot wird nach dem Ablauf ihres Zertifikats
      weiter beantwortet, nach einem Widerruf nur mit Eintrag im Bestand (Nachtrag 13.12.2026).
    zustand: erfuellt
    herkunft: U2-ADR-366-Nachtrag (08.10.2026), Befund ANFRAGE-VORLAGENFELD-ANBIETERUEBERGREIFEND
    pruefung:
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·P2] die Vorlage einer anderen Stelle bleibt unbekannt, in beiden Formen"
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·P8] eine unsignierte Anfrage, die sich als Eigentümerin ausgibt, löst nichts auf"
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·P9] ein Flag am Eintrag zählt nicht, nur die Prüfung am Umschlag"
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·P10] eine Vorlage ohne Beleg löst nichts auf"
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·P13] der Beleg wird nachgerechnet: gefälschter Beleg und nachgetragenes Feld lösen nichts auf"
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·P14] eine Vorlage im Depot wird nach dem Ablauf ihres Zertifikats weiter beantwortet"
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·P15] ein widerrufenes Anbieter-Zertifikat der Vorlage löst nichts auf"
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·P11] kein Orakel: fremde Vorlage und keine Vorlage ergeben byte-gleiche Zeilen"
  - aussage: >-
      Die Antwort geht als JWE nach U2-ADR-449 hinaus, und die Lese-App öffnet sie unverändert; der Block antwortAuf besteht den
      Wächter „genau diese Schlüssel“.
    zustand: erfuellt
    herkunft: U2-ADR-366-Nachtrag (08.10.2026)
    pruefung:
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·P5] die Antwort geht als JWE hinaus, die Lese-App öffnet sie unverändert"
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·P4] der Block besteht „genau diese Schlüssel“, ein eingeschmuggelter nicht"
  - aussage: >-
      Ein eigenes tpl_-Feld ohne Stelle (keine anbieterId, in keiner importierten Vorlage geführt) wird wie jedes andere Feld
      beantwortet, auch bei unsignierter Anfrage; dieselbe Definition mit anbieterId bleibt ohne geprüfte Anfrage unbekannt.
    zustand: erfuellt
    herkunft: U2-ADR-366-Nachtrag (09.10.2026), Punkt 7, erste und zweite Bedingung
    pruefung:
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·P16] ein eigenes tpl_-Feld ohne Stelle wird beantwortet; mit Stelle bleibt es ohne Prüfung unbekannt"
  - aussage: >-
      Ein Vorlagenfeld ohne anbieterId an der Definition bleibt ohne geprüfte Anfrage gesperrt (byte-gleich mit unbekannt),
      sobald eine importierte Vorlage es führt; ohne Vorlagen-Eintrag wird dasselbe Feld beantwortet.
    zustand: erfuellt
    herkunft: U2-ADR-366-Nachtrag (09.10.2026), Punkt 7, dritte Bedingung
    pruefung:
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·P17] ein Vorlagenfeld ohne anbieterId an der Definition bleibt gesperrt, wenn eine Vorlage es führt"
  - aussage: >-
      Zwei Stellen mit derselben Kennung und verschiedenen Schlüsseln bekommen im Depot getrennte Felder, Einträge, Codelisten und Module; keine bekommt
      Inhalte der anderen. Ein neuer Schlüssel gilt nur, wenn das Zertifikat den früheren nennt und dieser nicht widerrufen ist.
    zustand: erfuellt
    herkunft: U2-ADR-366-Nachtrag (24.12.2026), Punkte 1 bis 4
    pruefung:
      - tests/vorlagen-rueckweg.test.js "[Vorlagen-Rückweg·Gleichnamig] zwei Stellen mit gleichem Namen und Land: die eine bekommt das Feld aus der Vorlage der anderen nicht, in beiden Formen"
      - tests/provider-id-duplicate.test.js "[Anbieterkennung·D1] the other office gets nothing, in both forms; its answer equals that of a depot without the template"
      - tests/provider-id-duplicate.test.js "[Anbieterkennung·D2] the second office gets a field and an entry of its own, each request its own content"
      - tests/provider-id-duplicate.test.js "[Anbieterkennung·D3] a field that two offices already share is locked for both"
      - tests/provider-id-duplicate.test.js "[Anbieterkennung·D4] a new key of the same office gets its content when the certificate names the earlier one; a revoked one does not count"
      - tests/provider-id-duplicate.test.js "[Anbieterkennung·D5] a module of the other office stands beside the one in the depot, also after opening again"
  - aussage: >-
      Eine Vorlage ohne nachrechenbaren Beleg geht an keine gleichnamige zweite Stelle über: Sie bleibt unverändert, die geprüfte steht daneben, und keine
      Anfrage bekommt, was unter ihr eingetragen ist.
    zustand: erfuellt
    herkunft: U2-ADR-366-Nachtrag (24.12.2026), Punkt 7
    pruefung:
      - tests/provider-id-duplicate.test.js "[Anbieterkennung·D8·Rot-Beweis] a kernel that takes an entry without a proof for the same office hands the content over"
      - tests/provider-id-duplicate.test.js "[Anbieterkennung·D8] a field of a situation: each office keeps its own through new editions, also beside an entry without a proof"
  - aussage: >-
      Kein Ausgabeweg stellt ein Zertifikat mit einer Kennung aus, die eine andere Stelle trägt. Ein Antrag mit der Kennung oder der Art des Hauses wird
      abgewiesen.
    zustand: erfuellt
    herkunft: U2-ADR-366-Nachtrag (24.12.2026), Punkte 5 und 8
    pruefung:
      - tests/provider-id-duplicate.test.js "[Anbieterkennung·Reserviert] the identifier of the issuer is refused in a submission and at the issue, in capitals and in letters that look like it"
      - tests/provider-id-duplicate.test.js "[Anbieterkennung·Reserviert] a name in another script passes, whatever letter it begins with"
      - tests/provider-id-duplicate.test.js "[Anbieterkennung·D6·Regel] taken by another key is refused, the same key is a renewal, a new key needs the confirmation"
      - tests/provider-id-duplicate.test.js "[Anbieterkennung·D6·Stapel] two rows with one identifier: only the first gets a certificate; without a register none"
      - tests/provider-id-duplicate.test.js "[Anbieterkennung·D6·Werkzeug] customer certificate"
```
