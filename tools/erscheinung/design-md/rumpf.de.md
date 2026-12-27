# Vivodepot — Gestaltung

## Wofür Vivodepot steht

**Ihr Leben. Ihre Daten. Ihre Entscheidung.**

Vivodepot ist ein persönliches Depot, das alles Wichtige eines Lebens an einem Ort zusammenbringt – Familie, Finanzen, Wohnen,
Arbeit, Gesundheit –, verschlüsselt und bei den Menschen selbst. Die Unterlagen liegen verschlüsselt bei der Person selbst, und sie
entscheidet, was davon wohin geht.

Was dabei gilt:

- Die Anwendung sendet keine Daten aus Ihrem Depot an einen Server.
- Kostenlos · eine verschlüsselte Datei · offener Kern.
- Wir verkaufen keine Daten.
- Keine Tracking-Cookies, keine Analyse-Werkzeuge und keine Werbetechnologien.
- Vivodepot ist ein Werkzeug. Wir vermitteln keine Versicherungen, keine Finanzprodukte und keine Beratung.

Dieses Dokument beschreibt, wie Vivodepot aussieht und warum. Die Werte im Kopf und in den Tabellen sind erzeugt; sie kommen aus
der Gestaltungsdefinition (`tools/erscheinung/definition.json`), der Größenleiter (`tools/groessenleiter.json`) und dem
gebackenen Block VD-FORMATE (`tools/erscheinung/vd-formate.css`). Dieselben Werte stehen maschinenlesbar im Format der W3C Design
Tokens Community Group in `docs/design-tokens.tokens.json`. Wer einen Wert ändern will, ändert die Definition, nicht dieses Dokument.

## 1. Leitbild und Kennzeichen

Vivodepot ist ein persönliches Depot für alles Wichtige im Leben, und es soll sich anfühlen wie ein gut geführter Ordner auf einem
ruhigen Schreibtisch: warmes Papier, eine einzige Akzentfarbe, klare Linien, nichts, was um Aufmerksamkeit bittet. Zuerst steht die
Entscheidung, die Einzelheiten kommen auf Wunsch. Wer das Depot öffnet, sieht, wo er steht und was als Nächstes zu tun ist; alles
Weitere klappt auf, wenn man es braucht.

Die Kennzeichen:

- **Eine Akzentfarbe.** Salbei, das Grün aus dem Schild des Logos, heißt Handeln und Ort. Keine zweite Marke in der Oberfläche; das
  Gold bleibt im Logo.
- **Fläche statt Linie.** Bereiche trennen sich über Flächen in zwei, drei warmen Tönen. Linien sind Haarlinien an Grenzen; Karten
  tragen eine Haarlinie, Felder eine kräftigere Kante, damit man sieht, wo man schreiben kann.
- **Flach.** Karten tragen keinen Schatten. Schatten haben nur Dinge, die über der Seite schweben: Menü, Vorschlagsliste, Dialog.
- **Ruhige Schrift.** Inter in wenigen Stufen; der Titel einer Seite ist der einzige große Satz.
- **Hell, Nacht und hoher Kontrast mit derselben Bedeutung.** Eine Farbe heißt in jedem Modus dasselbe; nur ihr Wert ändert sich.
- **Maßstab ist der freigegebene Dummy vom 13.11.2026**, Rechner und Handy; seine Abweichungen sind am 25.11.2026 entschieden.
  Jeder Wert, den der Dummy nutzt, hat einen Namen in der Definition (U2-ADR-525).

## 2. Farben

Jede Farbe hat genau eine Bedeutung. Steht eine Farbe für Warnung, steht sie nirgends sonst; steht sie für Handeln, ist sie kein
Schmuck. Darum nennt die Tabelle zu jeder Farbe ihren Satz. Hell ist der Grundzustand. Nacht dunkelt die Flächen und hellt die
Tinte auf; die Akzentflächen bleiben, und die Schrift darauf bleibt hell. Hoher Kontrast setzt Tinte und Linie auf Schwarz, die
Seite auf Weiß und vertieft das Salbei auf 7:1 gegen Weiß.

{{tabelle:farben}}

Über den Farben liegen die Rollen der zweiten Schicht. Eine Stelle der Oberfläche nennt eine Rolle, nicht eine Farbe; ein anderes
Erscheinungsbild ändert die Farbe hinter der Rolle, nie die Rolle selbst.

{{tabelle:bedeutung}}

Die Person in einem Sub-Depot zeigt sich in ihrem eigenen Ton aus acht benannten Tönen, aber nur im Depot-Wechsler, im 3 px
schmalen Streifen oben und in der Kontextzeile. Die Oberfläche bleibt Salbei, damit niemand meint, in einer anderen Anwendung zu
sein.

## 3. Schrift und Größenleiter

Die Schrift ist Inter, im Paket mitgeliefert und nicht aus dem Netz geladen; PDFs tragen eine eigene Teilmenge derselben Schrift.
Jede Schriftgröße der Anwendung zeigt auf eine Stufe der Größenleiter; freie Größen gibt es nicht. Am Handy (bis
{{wert:umbrueche.schmal_bis_px}} px Breite) steigen Text, Beschriftung und Eingabe um eine Stufe, damit sie in der Hand lesbar
bleiben und iOS beim Tippen nicht heranzoomt.

{{tabelle:stufen}}

Gewichte: normal für Text, mittel für Knöpfe, halbfett für die aktive Stelle und Abschnittstitel, 650 für den Seitentitel. Die
Zeilenhöhe ist 1,45 für Text und 1,25 für Titel. Hinweise, Fehler und Kleingedrucktes werden nie kleiner als 14 px; was zu klein
ist, um gelesen zu werden, gehört nicht auf den Bildschirm.

## 4. Raster und Layout

Abstände kommen aus einer Reihe von sieben Stufen in Schritten von 4 und 8 px, mit Zwischenwerten für Stellen, die der Dummy so
zeigt. Sie stehen in rem, damit die Schriftgröße der Person die Abstände mitnimmt.

{{tabelle:abstaende}}

Am Rechner steht links die Seitenleiste, rechts der Inhalt, ab {{wert:umbrueche.dreispaltig_ab_px}} px Breite daneben ein
Seitenkasten. Felder stehen in einem Raster aus {{wert:raster.breit}} Spalten; jedes Feld ist halb oder ganz breit. Ab
{{wert:umbrueche.breit_ab_px}} px gilt die breite Ansicht; darunter wird das Raster einspaltig; auf Handybreite wird die Seitenleiste zum
Menü, und unten steht eine Leiste mit vier Zielen. Geprüft wird die schmale Ansicht bei 375 px Breite.

Die Trefferfläche ist am Handy und mit dem Finger mindestens {{wert:treffer.wert}} hoch und breit; am Rechner mit Maus misst ein
Knopf 34 px und eine Zeile der Seitenleiste 32 px, wie im Dummy. Die Schriftgröße lässt sich in zwei Schritten auf 112,5 % und 125 %
stellen; dazu kommt die Vergrößerung des Browsers. Weil Schriftgrößen und Abstände in rem stehen, bleibt die Seite bis 200 % Vergrößerung
benutzbar: Spalten brechen um, nichts muss seitwärts gerollt werden, kein Text wird abgeschnitten.

Benannte Maße des Aufbaus:

{{tabelle:masse}}

## 5. Tiefe, Formen und Radien

Vivodepot ist flach. Die Seite, die Seitenleiste und die Karten liegen auf einer Ebene und unterscheiden sich durch ihre Fläche.
Tiefe zeigt nur, was über der Seite liegt und wieder verschwindet: ein Menü und eine Vorschlagsliste mit leichtem Schatten, ein
Dialog und die Suchpalette mit tiefem Schatten und einem Schleier dahinter. Ein Band aus Farbe oben an einer Fläche zeigt, wo man
ist: Salbei für den aktiven Reiter, der Ton der Person im Sub-Depot.

{{tabelle:schatten}}

Ecken sind weich, aber nicht rund: 6 px für Felder, 7 px für Knöpfe, 8 px für Karten und Meldungen, 10 px für Menüs, 12 px für
Dialoge. Rund sind nur Pillen (Marken, Depot-Wahl) und Kreise (Zeichen der Person). Je größer eine Fläche, desto größer der Radius.

{{tabelle:radien}}

## 6. Bausteine je Oberfläche

Jede Elementart hat genau eine Vorlage, wie eine Formatvorlage in einem Textdokument. Die Vorlagen stehen in der dritten Schicht
der Definition; daraus wird der Block VD-FORMATE gebacken, eine Regel je Art unter einer `.vd-`-Klasse. Eine Stelle bezieht ihre
Vorlage, statt eigene Werte zu tragen.

{{tabelle:bausteine}}

- **Kern (die Anwendung).** Seitenleiste auf neutraler Fläche, Kopfleiste weiß mit Haarlinie, Inhalt auf Papier, Felder im Raster.
  Der Kern trägt sein Erscheinungsbild über das Erscheinungsbild-Modul des Hauses.
- **Studio.** Dieselben Vorlagen, gebacken in das Studio; eine Arbeitsfläche mit Seitenleiste, Fläche und Seitenkasten,
  dreispaltig ab {{wert:umbrueche.dreispaltig_ab_px}} px.
- **Lese-App.** Bezieht den Block VD-FORMATE und kennt eigene Nachtwerte. Sie zeigt nur und ändert nichts, darum
  hat sie keine Felder, aber dieselben Titel, Karten, Marken und Meldungen.
- **Website.** Für die Website gelten dieselbe Schrift, dieselben Farben und dieselbe Größenleiter. Die Website erklärt; die
  Anwendung handelt. Abweichungen der Website: Aufeinanderfolgende Abschnitte wechseln zwischen Weiß (--white) und neutraler Fläche (--flaeche-neutral), ohne Linien und ohne Verlauf; dunkle Bänder bleiben, die Fußzeile bleibt grün. Schaubilder und Tabellen dürfen die Bereiche in ihren Farben zeigen (--s-gesundheit bis --s-vorsorge), Schrift darauf in Tinte mit mindestens 4,5:1. Ab 768 px Breite gelten größere Stufen: Seitentitel 28 px, Abschnitt 20 px, Gruppe 17 px, Fließtext 16 px mit Zeilenhöhe 1,55, Hauptknopf 44 px hoch; Zeichnungen behalten die Stufen der Anwendung. Nichts steht mittig; ab 1280 px beginnt der Inhalt 90 px vom Rand, darunter 24 px.
- **Ausgaben als PDF.** Text in fast Schwarz, Inter als eingebettete Schrift, der Wortzug der geltenden Marke oben nur, wenn er auf
  Weiß lesbar ist; sonst dunkel. Jede Ausgabe trägt den Satz „Erstellt mit Vivodepot“. Die Notfallkarte ist genau eine Karte im
  Format A6, kein Blatt.
- **Ausgaben als QR.** Schwarz auf Weiß mit breitem Rand, Fehlerkorrektur M, als Bild mit einer Beschreibung für Bildschirmleser.
  Passt der Inhalt nicht in einen Code, teilt Vivodepot ihn in nummerierte Teile.

## 7. Modi

Vivodepot kennt drei Modi der Anwendung und eine Sicht für Angehörige. Jeder Modus hat eine Farbe, die nur das Haus setzt; keine
Marke darf sie ändern.

- **Anker (eigenes Depot).** Der Grundzustand. Salbei, keine Markierung.
- **Vollmacht (für eine andere Person).** Wer im Depot einer anderen Person arbeitet, soll es jederzeit sehen, ohne dass die
  Oberfläche fremd wird. Darum bleibt die Fläche Salbei; die Person zeigt sich in ihrem Ton im Streifen oben, im Kreis des
  Depot-Wechslers und in der Kontextzeile unter der Kopfleiste.
- **Angehörige.** Die planbare Sicht für Vertraute: wenige Blätter mit dem, was im Fall der Fälle gebraucht wird. Ihre Farbe ist
  ein gedämpftes Bernstein.
- **Notfall.** Rot und nur zum Lesen: Nichts lässt sich bearbeiten, nichts lenkt ab. Eine rote Marke „Notfall“, ein rotes Band an
  der Notfallkarte, Hinweise auf neue Fassungen verschwinden. Die Notfallfläche und ihre Schrift haben eigene Werte für hell und
  Nacht.

## 8. Niedrigschwelligkeit

Vivodepot soll ohne Fachwissen und ohne Anleitung gehen. Die Hilfen dafür stehen nicht in einem Menü versteckt, sondern im ersten,
immer offenen Abschnitt der Einstellungen und als Knöpfe in der Kopfleiste. Beide zeigen denselben Zustand.

- **Lupe heißt Schrift größer.** Eine eigene Lupe gibt es nicht mehr; die Schriftgröße ist die einzige Vergrößerung, in drei
  Stufen, und alles wächst mit, auch Abstände und Felder. Die Lupe in der Kopfleiste ist die Suche.
- **Kontrast.** Ein Schalter für hohen Kontrast: schwarze Tinte und Linie, weiße Fläche, vertieftes Salbei, Rahmen an jedem Feld.
- **Nacht.** Dunkle Flächen, helle Tinte, dieselben Bedeutungen. Ohne eigene Wahl folgt Vivodepot dem Gerät, für Nacht und für
  Kontrast; wer selbst schaltet, behält seine Wahl für diese Sitzung.
- **Pausen.** Niemand muss etwas in einem Zug erledigen. Vivodepot speichert selbst und sagt, dass Aufhören jederzeit geht;
  Bewegung bleibt klein und kurz.

## 9. Sprache in der Oberfläche

Die Oberfläche spricht erwachsen und sachlich. Schritte, Überschriften und Knöpfe heißen nach der Sache, nicht nach einer Frage an
die Person und nicht als Mitmach-Satz: „Testament“, nicht „Haben Sie ein Testament?“; „Sichern“, nicht „Jetzt sichern!“.

Wo ein Satz erklären müsste, steht lieber ein Muster: ein Pfeil, der zeigt, wohin es geht; ein Aufklapper statt eines Absatzes;
eine Marke statt eines Hinweises; ein richtig getipptes Wort wird in Salbei unterstrichen, statt dass ein Satz es bestätigt. Was
offensichtlich ist, wird nicht angesagt: kein „Klicken Sie hier“, kein „Tippen Sie auf den Knopf, um fortzufahren“. Wird ein Knopf
im Text genannt, steht dort seine echte Beschriftung, aus derselben Quelle wie der Knopf.

Eigenes und Eingelesenes werden gleich ernst genommen. Was die Person selbst einträgt, trägt kein Zeichen und keinen Zusatz.
Eingelesenes trägt ein kleines Zeichen und dahinter die Stelle, von der es kommt; Dokument und Datum stehen beim Antippen.

## 10. Barrierefreiheit

Maßstab ist WCAG 2.2 in der Stufe AA.

- **Kontrast.** In hell und hohem Kontrast Text mindestens 4,5:1 auf seiner Fläche, große Schrift und Zeichen 3:1; die Kante eines
  Felds 3:1 gegen jede Fläche, auf der es steht, auch nachts.
- **Fokus.** Jede bedienbare Stelle zeigt einen sichtbaren Fokus aus Tinte, 2 px breit und mit Abstand; Felder zeigen ihn als
  kräftigere Kante. Der erste Tab führt zu „Zum Inhalt springen“.
- **Ansagen.** Meldungen und das Speichern werden für Bildschirmleser angesagt, ohne den Fokus zu stehlen.
- **Trefferfläche.** Am Handy und mit dem Finger mindestens {{wert:treffer.wert}}; geschützte Stellen nie unter 24 × 24 px.
- **Vergrößerung.** Bis 200 % ohne Verlust von Inhalt oder Bedienung; bei 375 px Breite kein seitliches Rollen.
- **Bedeutung nie nur über Farbe.** Links sind unterstrichen, Stände tragen ein Wort, Fehler stehen als Satz am Feld.
- **Bewegung.** Kurze Übergänge ({{wert:uebergaenge.0.wert}} bis {{wert:uebergaenge.2.wert}}). Wer im Gerät weniger Bewegung
  wünscht, sieht Speichern, Hervorhebung, Warten und Vorlesen ohne Animation.

## 11. Regeln für fremde Marken

Vivodepot ist Infrastruktur: Eine Einrichtung kann ihr eigenes Erscheinungsbild mitbringen, als Modul, ohne den Kern zu ändern.
Ein Erscheinungsbild tauscht Werte, keine Regeln. Es darf die Farben der Marke setzen (Akzent, Flächen, Linien, Tinte), aber nur
den Farbton; die Helligkeit regelt Vivodepot, damit jede Marke lesbar bleibt. Trägt keine Fassung einer Markenfarbe die
Lesbarkeit, wird die Farbe abgewiesen, nicht abgedunkelt. Eine Einrichtung darf ihr Logo statt des Vivodepot-Logos zeigen; die
Anwendung zeigt „Bereitgestellt mit Vivodepot“, außer ein signiertes Modul schaltet den Hinweis ab; auf allem, was die Anwendung
verlässt, steht immer „Erstellt mit Vivodepot“.

Nicht ändern darf eine Marke, was Bedeutung trägt: Warnung, Fehler, Herkunft, Notfall, die Farben der Modi und der Ampel. Ein
Modul, das einen dieser Namen setzt, wird als Ganzes abgewiesen: Bedeutung ist keine Marke. Ebenso bleiben dem Haus die Mindestgröße der
Schrift, die Einstellung „Schrift größer“, der Fokus, die Anzeige der Sicherung und alles, was Prüfungen und Signaturen zeigt. Diese
Stellen stehen in einem Schutzblatt, das als letztes gilt. Verdrängt ein Erscheinungsbild eine geschützte Anzeige, fällt es weg, und
die Anwendung zeigt sich in ihrer Grundform. Ein Erscheinungsbild wird nur vor dem Öffnen eines Depots angewandt und nur aus einem
signierten Modul; eine Depot-Datei färbt die Anwendung nie um.

## 12. Do's and Don'ts

**Do**

- Eine Rolle oder einen Token der Definition nennen, nie eine Zahl oder einen Farbwert in die Regel schreiben.
- Eine neue Elementart als Vorlage in die Definition aufnehmen und backen; dann bezieht jede Oberfläche sie.
- Mit Fläche trennen, Linien nur an Grenzen ziehen, eine kräftige Kante nur um Felder.
- Den Titel nach der Sache benennen; eine Seite, ein Titel.
- Zuerst die Entscheidung zeigen, Einzelheiten aufklappbar.
- In hell, Nacht und hohem Kontrast prüfen, am Rechner und bei 375 px Breite.

**Don't**

- Keine zweite Akzentfarbe, kein Gold in der Oberfläche, kein Bernstein außer für Warnung.
- Keinen Schatten auf Karten; keine Rahmen um Abschnitte.
- Keine Schrift unter 14 px, keine Größe außerhalb der Leiter.
- Keine erklärenden Sätze, wo ein Muster reicht, und keine Anleitung zu offensichtlichen Knöpfen.
- Keine Zeichen oder Zusätze an selbst Eingetragenem.
- Kein Modul, das Warnung, Notfall, Herkunft oder Modusfarben anfasst.
- Keine Werte von Hand in dieses Dokument schreiben; es wird erzeugt.
