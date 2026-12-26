# U2-ADR-493: Studio in zwei Ebenen — Eingang nach dem Ziel, die Fachebene dahinter

**Status:** Angenommen (08.10.2026)
**Datum:** 08.10.2026
**Kategorie:** STUDIO, GESTALTUNG, ZUGÄNGLICHKEIT
**Linie:** U2
**Bezug:** U2-ADR-473 (Erscheinungsbild als Modul, „Salbei mit Glas“ W5a) · U2-ADR-483 (Vorprüfung im Studio, Einlass-Regeln) ·
U2-ADR-427 (Templates im Rezept) · Grundsatz „im fertigen Gerüst ist nichts fest verdrahtet“ (05.10.2026)
**Status heute:** gilt — Belege im `konformitaet`-Block unten.

## Frage

Das Studio ist die Selbstbedienung einer Einrichtung: Sie richtet Vivodepot für ihre Menschen ein, ohne zu programmieren. Bis
08.10.2026 begann es mit der Frage nach dem Werkzeug („Womit möchten Sie anfangen?“: leere Vorlage, Beispiele, CSV, Entwurf).
Eine Einrichtung ohne IT traf auf dem Weg bis zur Einreichung an sieben Stellen auf etwas, wofür sie Hilfe gebraucht hätte
(Beispielwahl; Kennung, Kürzel und Code-System; Rechtsform; Schlüsseldateien; Anhang per Hand; Warten ohne Status; Erinnerung
vor Ablauf). Vier von sieben Startbeispielen waren Gesundheit und Pflege. Das Studio trug außerdem eine eigene, abgeschriebene
Farbpalette, die der App davonlief. Wie soll das Studio aufgebaut sein, damit eine Einrichtung ohne Hilfe durchkommt, ohne dass
dem Fachpublikum (Integratoren) etwas verloren geht?

## Entscheidung

1. **Zwei Ebenen.** Der Eingang fragt nach dem Ziel: „Richten Sie Vivodepot für Ihre Einrichtung ein“ — „Was möchten Sie
   anbieten?“, sechs Kacheln ohne Fachbegriffe, sektorübergreifend. Das bisherige Studio steht unverändert als **Fachebene**
   dahinter, vom Eingang in einem Klick erreichbar (Kopf „Fachebene“, Kachel „Etwas anderes“) und ebenso zurück.
2. **Eine Kachel verspricht nur, was das Studio kann.** Führt keine Funktion des Studios zum Ziel, ist die Kachel ein Hinweis
   ohne Ziel (ⓘ statt Pfeil, aufklappbar), bis die Funktion gebaut ist. Kein Kacheltext verspricht eine Direktübertragung;
   die Person übergibt selbst.
3. **Der Assistent endet im Fachweg.** Der Assistent („Aufnahmebogen“: Einrichtung, Bogen) legt die Felder über denselben Weg an
   wie die Arbeitsfläche der Fachebene und öffnet dann den bestehenden Weg „Fertigstellen und einreichen“, vorbelegt. Beide
   erzeugen dieselbe Datei und bestehen dieselbe Vorprüfung (U2-ADR-483); es gibt keinen zweiten Einreichweg.
4. **Die Vorschau zeigt nur, was die App heute zeigt.** Die Karte „So sieht die Person es in ihrem Depot“ trägt Siegel und
   Wortlaut aus dem Textsatz der App, keine Aussage, die die App noch nicht trägt.
5. **Das Erscheinungsbild des Studios kommt aus dem Erscheinungsbild-Modul der App.** Ein Erzeuger bäckt Schrift, Grund-Tokens
   und das Glas der App-Flächen samt deckendem Rückfall (bei „Transparenz reduzieren“ und im Hochkontrast) in eine Region der
   Studio-Datei. Werte werden nicht abgeschrieben; weicht die Region vom Modul ab, ist die Prüfung rot. Die Farb-Wächter blenden
   diese Region nur aus, wenn sie genau einmal da ist und der frisch erzeugten gleicht.
6. **Zugänglichkeit gehört zum Eingang.** Die Fehlerliste der Angaben erreicht Bildschirmleser (role="alert", aria-invalid,
   Fokus aufs erste Feld); auf schmalen Bildschirmen öffnet der Feld-Editor als Blatt von unten.

## Abgrenzung

- Nicht Teil dieser Entscheidung: der Schritt „Aussehen“ (S3, mit dem Einlass des Design-Moduls), eine einzige Schlüsseldatei im
  Schritt „Einreichen“ (S4, braucht eine eigene Krypto-Entscheidung), weitere Assistenten (S5), eine freiwillige Rechtsform
  (ändert das Einreich-Schema). Sie folgen als eigene Wagen.
- Die Fachebene bleibt in Funktion und Text so, wie sie war; geändert sind nur Erscheinungsbild, Zugänglichkeit und Sätze, die
  eine Quellenprüfung als falsch oder überzogen fand.

## Nachtrag 14.10.2026 — Die Fachebene bedienen auch Stellen ohne Fachleute

**Status:** Angenommen (14.10.2026, Wort der Gegenlesung vor dem Bau). **Bezug:** A523 (ein Erscheinungsbild geht nur signiert ein) · U2-ADR-096 und U2-ADR-325 (Listen mit Unterfeldern). Der Nachtrag ändert die Abgrenzung oben: die Fachebene ändert sich in den unten genannten Punkten in Funktion und Text.

### Anlass

U2-ADR-493 ließ die Fachebene unverändert und änderte nur den Eingang davor. Eine Prüfung des Studios am iPad (14.10.2026) ging
den Weg, den eine Einrichtung ohne IT bei einer Vorführung geht: Anfrage stellen, Beispiel laden, ausprobieren, vorab prüfen.
Auf diesem Weg hakte die Fachebene an fünf Stellen:

- In der Anfrage stand der Vorschlag „Anfrage-<Datum>“ als Text im Feld „Ihr Zeichen“. Wer hineintippte, hängte an ihn an.
- Unter „Ausprobieren“ (heute „Vorschau“) hatte „+ Eintrag hinzufügen“ bei einer Liste keine Wirkung, auch wenn die Liste Unterfelder trug.
- Die Feldliste zeigte unter jedem Feld die Kennung (`identity.givenName`). Eine Einrichtung liest das als Technik.
- Vier der Beispiele und Kacheln der Fachebene sprachen von Gesundheit und Pflege; außer der Notariats-Erfassung gab es kein
  Beispiel aus einem anderen Bereich.
- Ein Erscheinungsbild ohne Signatur endete in einer roten Fehlermeldung, die die Folge nicht als nächsten Schritt nannte.

Die Fachebene wird also auch von Stellen bedient, die keine Fachleute haben. Das ist der Grund dieses Nachtrags.

### Entscheidung

1. **„Ihr Zeichen“ ist ein Vorschlag, kein Text.** Der Vorschlag steht als Platzhalter; Getipptes ersetzt ihn. Bleibt das Feld
   leer, gilt der Vorschlag. Die Anfrage selbst ändert sich nicht: sie trägt wie bisher ein Zeichen.
2. **Eine Liste mit Unterfeldern lässt sich unter „Vorschau“ ausfüllen.** „+ Eintrag hinzufügen“ legt eine Zeile mit den
   Eingaben der Unterfelder an, „Entfernen“ nimmt sie weg. Das ist Vorschau; die Vorlage ändert sich dadurch nicht. Eine Liste
   ohne Unterfelder sagt das, statt einen Knopf ohne Wirkung zu zeigen.
   Wer ein Listenfeld im Editor bearbeitet (etwa umbenennt), behält seine Unterfelder; bis hierher ersetzte jede Eingabe das
   Feld ohne sie.
3. **Kennungen sind eingeklappt, nicht gelöscht.** Ab Werk zeigt die Feldliste keine Kennung; jede Zeile trägt sie im `title`,
   ein Schalter „Kennungen zeigen“ blendet sie ein. Die Kennungen sind Vertrag und bleiben unverändert. Was eine Vorlage trägt,
   hängt am Schalter nicht: die Einreichung ist mit und ohne Schalter byte-gleich.
4. **Gesundheit ist höchstens ein Drittel der Beispiele, abgerundet.** Gezählt wird über alle Beispiele der Fachebene, nicht
   über eine Auswahl. Dazu kommen Beispiele aus Verein, Kommune, Stadtbibliothek und Arbeitgeber, mit erfundenen Inhalten. Jedes
   Beispiel hat seine Kachel, besteht die Vorprüfung und trägt keine Liste ohne Unterfelder.
5. **Ein Erscheinungsbild ohne Signatur bekommt einen Hinweis mit der Folge.** Er sagt, dass das Erscheinungsbild erst angewendet
   wird, wenn es signiert und von Vivodepot bestätigt ist, und führt zu „Angaben und Schlüssel“. Die Regel aus A523 bleibt
   unberührt: ein Erscheinungsbild geht nur signiert ein. Der Hinweis sagt nichts, was es nicht gibt.

### Abgrenzung

- Nicht Teil dieses Nachtrags: Unterfelder einer Liste im Feld-Editor anlegen und ändern. Eine Liste mit Unterfeldern entsteht
  heute über einen Entwurf, eine CSV-Datei oder ein Beispiel. Der Editor dafür braucht einen eigenen Wagen mit Durchstich bis in
  die App.
- Nicht Teil: die übrigen technischen und englischen Wörter der Fachebene und des Erscheinungsbild-Blocks; der Schritt
  „Aussehen“ (U2-ADR-493, Abgrenzung). Sie folgen als eigene Wagen.

## Nachtrag 15.10.2026 — Anordnung nach Bereichen

Eine Einrichtung baut ihre Vorlage nach Bereichen gegliedert. Ein Feld aus dem Register kommt darum in seinen Bereich, in der
Reihenfolge des Feldkatalogs; die Bereiche stehen in ihrer festen Folge (Identität & Person zuerst). Gezogen auf eine Karte landet
ein Feld weiter genau dort. „Nach Bereichen ordnen“ sortiert vorhandene Felder einmal so. Ein Registerfeld steht höchstens einmal
in der Vorlage. Der Knopf der Ansicht heißt „Vorschau“ statt „Ausprobieren“. Kein Schema, keine Signatur, kein Kern.

## Nachtrag 10.11.2026 — Die Vorschaukarte trägt den Chip „Vorschau“

**Status:** Angenommen (10.11.2026). **Bezug:** Nr. 4. Die Vorschau liegt vor dem Einreichen; dort ist nichts geprüft, und das Siegel
„Geprüft“ der App steht bei geprüften Anfragen. Die Karte trägt darum den Chip „Vorschau“ (EN „Preview“). Wortlaut und Fußzeile
kommen weiter aus dem Textsatz der App; Nr. 4 gilt für sie unverändert, für das Siegel gilt dieser Nachtrag.

## Nachtrag 10.11.2026 — S4 erfüllt: eine Schlüsseldatei je Einreichung

**Status:** Angenommen (10.11.2026). **Bezug:** Abgrenzung oben (S4). S4 erfüllt: eine Schlüsseldatei je Einreichung, Namen und Chips;
Belege: die drei Proben im Block unten. Gateway-Punkte 8/9 und Betriebsablauf 10 liegen bei Krypto.

## Nachtrag 14.11.2026 — Eine Arbeitsfläche

**Status:** Angenommen (14.11.2026). **Bezug:** Nr. 1, 3 und 4; Nachtrag 14.10.2026; Nachtrag 10.11.2026 (Vorschaukarte);
U2-ADR-495. Der Assistent „Aufnahmebogen“ hielt eine zweite Feldliste, eine zweite Bausteinliste und eine zweite Vorschau, die
nur in eine Richtung in die Arbeitsfläche übergingen; der Kopf-Schalter „Einfach | Expertensicht“ teilte dasselbe Werkzeug in zwei.

1. **Es gibt eine Arbeitsfläche.** Der Kopf-Schalter und der Assistent „Aufnahmebogen“ entfallen. Nr. 1 gilt für den Eingang
   weiter (Kacheln nach dem Ziel, ohne Fachbegriffe); „Vorlage erstellen“, „Aufnahmebogen“ und „Etwas anderes“ führen auf den
   Start der Arbeitsfläche.
2. **Der Start** trägt den Namen der Stelle, ihre Angaben (zugeklappt; sie klappen auf, sobald der Name steht), die einfachen
   Beispiele und darunter die bisherigen Wege (leere Vorlage, Beispiele, CSV-Datei, Entwurf, Angehörigen-Blatt, weitere
   Möglichkeiten). Der Vorschlag zum Land und die Rechtsform nach Art (U2-ADR-495) bleiben, wie sie sind.
3. **Die Arbeitsfläche** hat drei Teile: die Bausteinliste, die Vorlage mit Name und Zweck, rechts die „Vorschau der Anfrage“
   (Stelle, Titel, Zweck, Datenfelder mit Pflicht oder freiwillig; keine Beispielperson, keine Beispieldaten). Bearbeitet wird in
   der Karte des Felds, auf schmalen Bildschirmen im Blatt von unten; die technischen Angaben (Code-System, Bereich, Gruppe,
   Herkunft) liegen dort zugeklappt.
4. **Nr. 3 gilt fort** in dieser Form: ein Beispiel vom Start legt seine Felder über denselben Weg an wie ein Baustein der
   Liste; es gibt eine Feldliste und einen Einreichweg.
5. **Nr. 4 und der Nachtrag vom 10.11.2026** gelten für die „Vorschau der Anfrage“: sie heißt Vorschau und trägt kein „Geprüft“.
6. **Wörter.** „Fertigstellen“ zeigt für jede Vorlage die Alltagswörter; das Angehörigen-Blatt behält die Fachwörter. Die
   Hilfe folgt derselben Regel; ein Weg von einer Vorlage zu den technischen Begriffen der Hilfe ist ein eigener Schritt. Dem Fachpublikum geht keine Funktion verloren: jedes
   Bedienelement des Studios hat im Verzeichnis `tests/fixtures/umbau-verzeichnis-studio.json` einen Platz oder einen Befund.

Nicht Teil dieses Nachtrags: der Assistent „Anfrage an Personen“ bleibt; die Bausteine „Eigene Frage“ und „Auswahl“ folgen als
eigener Wagen. Kein Schema, keine Signatur, kein Kern.

## Nachtrag 16.11.2026 — Der Start ist der Anfang (Vorgabe-Dummy, S-1)

**Status:** Angenommen (16.11.2026). **Bezug:** Nr. 1; Nachtrag 14.11.2026. Der Vorgabe-Dummy vom 14.11.2026 beginnt im Start;
drei Kacheln des Eingangs („Vorlage erstellen“, „Aufnahmebogen“, „Etwas anderes“) führten nur dorthin zurück.

1. **Der Eingang entfällt.** Das Studio beginnt im Start: Überschrift, ein Satz, was eine Stelle hier tut, der Name der Stelle,
   dann „Neu beginnen“ (leere Vorlage, CSV-Datei) und „Mit einem Beispiel beginnen“ (drei Beispiele, je mit den ersten Feldern).
2. **„Weitere Wege“** (zugeklappt) trägt alles Übrige: die einfachen Beispiele, die übrigen Beispiele, das Angehörigen-Blatt,
   den Entwurf, die Ziel-Kacheln des bisherigen Eingangs („Anfrage an Personen“, „Dokumente empfangen“, „Daten bereitstellen“,
   „Eigenes Erscheinungsbild“), „So läuft es ab“, „Weitere Möglichkeiten zeigen“ und den Herkunftssatz. Nr. 1 gilt für diese
   Kacheln weiter (nach dem Ziel, ohne Fachbegriffe, ohne Direktübertragung).
3. **„Antworten“** steht im Kopf. Die Arbeitsfläche nennt im Kopf den Namen der Vorlage; die Feldkarte trägt Name und
   Pflicht/Freiwillig zum direkten Ändern; auf schmalen Bildschirmen schalten zwei Reiter zwischen Vorlage und Vorschau.

Die Zeilen des Dummys stehen je mit Kennung in `tests/studio-dummy-zeilen.test.js`. Kein Schema, keine Signatur, kein Kern.

## Nachtrag 20.12.2026 — Gestaltung und Marke kommen aus Modulen

**Status:** Angenommen (20.12.2026). **Bezug:** Nr. 5, in einem Punkt geändert: Es gibt keine Region im Studio mehr.

1. Das Studio trägt weder Gestaltungswerte noch Marke. Beides liest es beim Start aus den Modulen ab Werk: Modultyp
   `erscheinungsbild-studio` und `branding`. Die Werte kommen weiter aus dem Erscheinungsbild-Modul der App, jetzt beim Modulbau.
2. Fehlt ein Modul oder ist es ungültig, zeigt das Studio den Browser-Standard und keine Marke; die Schutzregeln bleiben.
3. Die Form von Seitenkasten, Fußzeile und Reiterleiste steht im Studio-Modul (Teil `studio-elementarten`), mit den Werten von vorher.

```yaml
konformitaet:
  - aussage: >-
      Das Studio trägt keine Gestaltung im eigenen Quelltext; sein Erscheinungsbild-Modul übernimmt die App-Werte Wert für Wert,
      fällt bei „Transparenz reduzieren“ und im Hochkontrast deckend zurück, und eine Region im Studio ist rot.
    zustand: erfuellt
    herkunft: U2-ADR-493 (08.10.2026), Nachtrag 20.12.2026
    pruefung:
      - tests/studio-glas-wie-app.test.js "[Glas] das Studio-Modul ab Werk trägt das Glas, genau so, wie der Erzeuger es aus dem Modul der App bäckt; das Studio trägt keine Region"
      - tests/studio-glas-wie-app.test.js "[Glas] bei „Transparenz reduzieren“ und im Hochkontrast fällt jede Glasfläche deckend und ohne backdrop-filter zurück"
      - tests/studio-glas-wie-app.test.js "[Glas · Rot-Beweis] eine Region STUDIO-ERSCHEINUNG im Studio macht --check rot"
  - aussage: >-
      Das Studio beginnt im Start; die Ziel-Kacheln unter „Weitere Wege“ fragen nach dem Ziel, ohne Fachbegriffe und ohne
      Direktübertragung; die Fachebene liegt einen Klick dahinter, ohne Kopf-Schalter; eine Kachel ohne tragende Funktion ist ein
      Hinweis ohne Ziel.
    zustand: erfuellt
    herkunft: U2-ADR-493 (08.10.2026), Nachträge 14.11.2026 und 16.11.2026
    pruefung:
      - tests/studio-eingang.test.js "[Eingang · 1] keine Fachbegriffe im Eingang, deutsch und englisch"
      - tests/studio-eingang.test.js "[Eingang · 2] kein Kacheltext verspricht eine Direktübertragung"
      - tests/studio-eingang.test.js "[Eingang · 6] der Start ist der Anfang; die Fachebene liegt einen Klick dahinter („Weitere Möglichkeiten zeigen“), ohne Kopf-Schalter"
      - tests/studio-eingang.test.js "[Eingang · 6 · Rot-Beweis] ein Studio-Ziel an „Dokumente empfangen“ fiele auf"
  - aussage: >-
      Ein Beispiel vom Start legt Felder über denselben Weg an wie die Bausteinliste der Arbeitsfläche und übergibt an den
      bestehenden Einreichweg; eine Auswahl nur mit Antworttexten kommt vollständig im Paket an.
    zustand: erfuellt
    herkunft: U2-ADR-493 (08.10.2026), Nachtrag 14.11.2026
    pruefung:
      - tests/studio-assistent.test.js "[Assistent · Gleichlauf] ein Register-Feld aus dem Beispiel ist dasselbe Feld wie aus der Bausteinliste"
      - tests/studio-assistent.test.js "[Assistent · B1] „Anliegen“ mit drei Antworttexten kommt mit allen drei im Paket an, jede mit Code"
      - tests/studio-assistent.test.js "[Assistent · Übergabe] ein Beispiel legt die Felder an; „Fertigstellen“ belegt den Namen vor; Rechtsform nur, wo das Modul sie der Art zuordnet"
  - aussage: >-
      Die „Vorschau der Anfrage“ heißt Vorschau und trägt kein „Geprüft“ und keine Aussage, die die App nicht trägt.
    zustand: erfuellt
    herkunft: U2-ADR-493 (08.10.2026), Nachträge 10.11.2026 und 14.11.2026
    pruefung:
      - tests/studio-assistent.test.js "[Assistent · Karte · Rot-Beweis] ein „Geprüft“-Siegel, ein erfundenes Siegel und eine erfundene Fußzeile werden gefunden"
      - tests/studio-sd.test.js "[S-D · Karte] die Karte heißt „Vorschau der Anfrage“, nirgends „Geprüft“"
  - aussage: >-
      Die Fehlerliste der Angaben erreicht Bildschirmleser und setzt den Fokus ins erste fehlerhafte Feld.
    zustand: erfuellt
    herkunft: U2-ADR-493 (08.10.2026)
    pruefung:
      - tests/studio-glas-wie-app.test.js "[B6 · Klasse] jede Meldung von validiereStammdaten, die ein Feld der Maske meint, ist einem Feld zugeordnet, und das Feld existiert"
  - aussage: >-
      „Ihr Zeichen“ trägt den Vorschlag als Platzhalter; Getipptes ersetzt ihn, ein leeres Feld nimmt ihn.
    zustand: erfuellt
    herkunft: U2-ADR-493, Nachtrag 14.10.2026
    pruefung:
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Zeichen] der Vorschlag ist Platzhalter: Getipptes ersetzt ihn, ein leeres Feld nimmt ihn"
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Zeichen · Rot-Beweis] mit dem Vorschlag als Text hängt Getipptes an"
  - aussage: >-
      Eine Liste mit Unterfeldern bekommt unter „Vorschau“ einen Knopf mit Wirkung, ohne Unterfelder einen Satz.
    zustand: erfuellt
    herkunft: U2-ADR-493, Nachtrag 14.10.2026
    pruefung:
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Liste] eine Liste mit Unterfeldern bekommt unter „Vorschau“ einen Knopf mit Wirkung, ohne Unterfelder einen Satz"
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Liste · Rot-Beweis] der frühere Knopf ohne Wirkung fällt auf"
  - aussage: >-
      Ein Listenfeld, das im Editor bearbeitet wird, behält seine Unterfelder.
    zustand: erfuellt
    herkunft: U2-ADR-493, Nachtrag 14.10.2026
    pruefung:
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Editor] ein umbenanntes Listenfeld behält seine Unterfelder"
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Editor · Rot-Beweis] ohne die Übernahme der Unterfelder verliert die Liste sie beim Umbenennen"
  - aussage: >-
      Kennungen sind ab Werk eingeklappt und über einen Schalter erreichbar; die Einreichung ist mit und ohne Schalter byte-gleich.
    zustand: erfuellt
    herkunft: U2-ADR-493, Nachtrag 14.10.2026
    pruefung:
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Kennungen] ab Werk eingeklappt, über den Schalter erreichbar; die Einreichung ist mit und ohne Schalter byte-gleich"
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Kennungen · Rot-Beweis] eine ab Werk sichtbare Kennung fällt auf, und eine Vorlage, die vom Schalter abhängt, ist nicht byte-gleich"
  - aussage: >-
      Gesundheit ist höchstens ein Drittel aller Beispiele der Fachebene, abgerundet; jedes Beispiel hat seine Kachel und besteht
      die Vorprüfung ohne Liste ohne Unterfelder.
    zustand: erfuellt
    herkunft: U2-ADR-493, Nachtrag 14.10.2026
    pruefung:
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Beispiele] Gesundheit höchstens ein Drittel aller Beispiele (abgerundet); jedes Beispiel hat seine Kachel; Verein, Kommune, Bibliothek, Arbeitgeber sind da"
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Beispiele] jedes Beispiel besteht die Vorprüfung, und keine Liste steht ohne Unterfelder da"
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Beispiele · Rot-Beweis] ohne die vier neuen Beispiele ist Gesundheit mehr als ein Drittel, und ein Beispiel ohne Ort fällt auf"
  - aussage: >-
      Ein Modul ohne Schlüssel bekommt einen Hinweis mit dem Weg zu Angaben und Schlüssel, keine rote Fehlermeldung; das gilt für
      jeden der acht Modulknöpfe, die alle über denselben Ausgang gehen (vorher nur für das Erscheinungsbild).
    zustand: erfuellt
    herkunft: U2-ADR-493, Nachtrag 14.10.2026; 29.11.2026 (Module gehen als Antragsdatei an die Signierstelle, ein Ausgang für alle)
    pruefung:
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Modul ohne Schlüssel] ein Hinweis und der Knopf zu Angaben und Schlüssel, keine rote Fehlermeldung"
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Modul ohne Schlüssel · Rot-Beweis] eine rote Meldung ohne Weg fällt auf"
  - aussage: >-
      Ein Registerfeld steht dort, wo es abgelegt wird (am Ende, in der Folge des Antippens); „Nach Themen ordnen“ sortiert vorhandene
      Felder nach Bereichen in Katalog-Reihenfolge, Identität & Person vorn, und die Einreichung bleibt gültig; ein Registerfeld steht
      höchstens einmal in der Vorlage.
    zustand: erfuellt
    herkunft: U2-ADR-493, Nachtrag 15.10.2026 (Anordnung nach Bereichen), 12.11.2026 (Ablegen bestimmt die Folge, „Nach Themen ordnen“ als Knopf)
    pruefung:
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Feldordnung] ein Feld per + steht dort, wo es abgelegt wird: am Ende, in der Folge des Antippens (12.11.2026, ersetzt die Katalog-Ordnung beim Antippen)"
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Feldordnung · Rot-Beweis] mit dem früheren Einordnen nach Katalog rückt das Finanzfeld ans Ende (Marke Rot-Beweis)"
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Feldordnung] „Nach Themen ordnen“: Bereiche in fester Folge, Katalog-Reihenfolge darin; die Einreichung ist gültig und trägt die Folge"
      - tests/studio-vorfuehrpfad.test.js "[Vorführpfad · Feldordnung] ein Registerfeld, das schon da ist, wird nicht noch einmal angelegt; das Studio sagt es"
  - aussage: >-
      Eine Schlüsseldatei je Einreichung (die Sicherung, `.vdkey`, mit der Warnung vorn im Namen); Antragsdatei, Einreichung und
      Umschlag tragen auf keiner Ebene ein Feld `d` und kein Kennfeld der Sicherung, und die Namen filtern den Namen der Einrichtung.
    zustand: erfuellt
    herkunft: U2-ADR-493, Nachtrag 10.11.2026 (S4)
    pruefung:
      - tests/studio-dateinamen-einreichung.test.js "[Inhalt] Antragsdatei, Einreichung und Umschlag tragen auf keiner Ebene ein Feld `d` und kein vivodepotProtectedKey"
      - tests/studio-dateinamen-einreichung.test.js "[Inhalt·Rot-Beweis] das Suchwerkzeug findet `d` und das Kennfeld auf jeder Ebene"
      - tests/studio-dateinamen-einreichung.test.js "[Dateinamen] die Tabelle: Warnung vorn, Endung .vdkey nur bei Schlüsseldateien, DE und EN"
  - aussage: >-
      Es gibt eine Arbeitsfläche: kein Kopf-Schalter, kein zweiter Raum; der Start trägt Name der Stelle, zugeklappte Angaben und
      Beispiele; rechts steht die Vorschau der Anfrage, die technischen Angaben liegen zugeklappt in der Feldkarte; jedes
      Bedienelement des Studios hat einen Platz oder einen Befund.
    zustand: erfuellt
    herkunft: U2-ADR-493, Nachtrag 14.11.2026
    pruefung:
      - tests/studio-eine-flaeche.test.js "[Eine Fläche] Vorschau der Anfrage rechts, Name und Zweck über der Feldliste, Technisches zugeklappt in der Feldkarte"
      - tests/studio-eine-flaeche.test.js "[Eine Fläche · Start] Name der Stelle, Beispiele und leere Vorlage stehen offen da, die Angaben der Stelle zugeklappt; kein zweiter Raum, kein Kopf-Schalter"
      - tests/studio-eine-flaeche.test.js "[Eine Fläche · Start · Rot-Beweis] ein zurückgekehrter Kopf-Schalter, ein zweiter Raum und Angaben außerhalb der Klappe werden gemeldet"
      - tests/studio-einstieg-endet-im-einstieg.test.js "[Einstieg] der Start ist die erste Ebene: keine Kacheln, die nur auf ihn zurückführten („Vorlage erstellen“, „Aufnahmebogen“, „Etwas anderes“); kein Kopf-Schalter"
      - tests/studio-dummy-zeilen.test.js "[Studio·Dummy] alle Zeilen von S-1 stehen im Studio"
      - tests/studio-dummy-zeilen.test.js "[Studio·Dummy·Rot-Beweis] ein zurückgekehrter Eingang, ein fehlender Kopf-Ort und eine Karte ohne Pflicht-Schalter werden rot"
      - tests/umbau-verzeichnis-studio-deckung.test.js "[Umbau-Studio] jede Funktion der Fachebene hat einen Platz"
```
