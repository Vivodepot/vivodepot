# Changelog

Alle nennenswerten Änderungen an diesem Projekt werden hier festgehalten.

Das Format folgt [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), dieses Projekt hält
sich an [Semantic Versioning](https://semver.org/lang/de/).

**Sicherheitshinweise je Fassung.** Eine ausgelieferte Fassung bekommt eine eigene Überschrift in der
Form, die die App anzeigt (`## [v1.0.818] – 2026-09-28`; die Zahl nach dem letzten Punkt ist die
Fassung). Darunter trägt `### Sicherheit` je behobener Schwachstelle einen Listenpunkt mit ihrer Nummer aus
dem Schwachstellen-Register und dem, was zu tun ist.
Der Listenpunkt entsteht im selben Commit wie die Korrektur. Daraus entstehen die
Sicherheitshinweise der Versionsseite (aus dem internen Versionsregister); `tools/fassungen-register.js --check`
(pre-commit) ist rot, wenn eine als korrigiert geführte Schwachstelle hier fehlt.

**Wie ein Eintrag formuliert wird.** Jeder Punkt beginnt bei dem, der die Änderung bemerkt (Nutzerin, Einrichtung,
wer im Studio arbeitet), und sagt, was sich für ihn ändert. Die Prüfung dahinter steht im Nebensatz, eine Bedingung
bleibt im Satz. Beispiel: „Studio: Erzeugt eine Einrichtung ein Erscheinungsbild ohne Signatur, nennt das Studio jetzt
die Folge. Für die Nutzer heißt das: Sie sehen die Anwendung weiter im gewohnten Aussehen, bis das Erscheinungsbild
signiert und von Vivodepot bestätigt ist.“ Bestehende Einträge bleiben, wie sie sind.

## [v1.0.1121] – 2026-12-29

### Geändert
- Ohne Sicherungskopie ist die Speicheranzeige jetzt rot und trägt ein Warndreieck und einen Knopf. Ein Tippen auf die Anzeige nennt den Stand der Sicherungskopie. Das gilt auch, wenn die Sicherungskopie fällig ist.
- Zusammenführen: Wird die Freigabe einer Angabe durch das Zusammenführen zurückgenommen, nennt die Anwendung die Angabe.
- Eine Datei, die mit v1121 gespeichert wurde, öffnen ältere Fassungen ab v787 nur zum Lesen.
- Importieren und Zusammenführen: Lauten zwei Einträge gleich und ergänzen sie sich, zum Beispiel durch einen weiteren Code, kann die Anwendung beides ohne Rückfrage in einem Eintrag behalten, etwa bei Medikamenten. Fragt sie, zeigt sie beide Angaben, zum Beispiel bei verschiedener Dosis. Bei zwei Personen mit demselben Namen kann die Frage auch nennen, worin sie sich unterscheiden.
- Empfängerkreise: „Nicht exportiert“ nennt jetzt auch Dateien, die der Empfängerkreis nur deshalb nicht bekommt, weil sie als sensibel markiert sind.
- In Dialogen steht die Beschriftung neben dem Kästchen, die ganze Zeile lässt sich antippen.
- Sind Nachtmodus und hoher Kontrast zugleich eingeschaltet, zeigt die Anwendung eine eigene Darstellung mit heller Schrift auf dunklem Grund und hohem Kontrast.
- Die Anwendung druckt jetzt auch bei eingeschaltetem Nachtmodus dunkle Schrift auf weißem Grund.
- Texte nennen eine Praxis, Behörde oder Bank jetzt „Institution“ statt „Stelle“.
- Studio: Ein Beispiel ersetzt eigene Eingaben nur noch nach einer Rückfrage. Knöpfe zum Auswählen einer Datei stehen in der Sprache des Studios.
- Aussteller: Eine signierte Einreichung ohne Signatur über die Angaben zur Einrichtung wird abgelehnt. Ein solches Paket im Studio neu erstellen.
- Für Entwicklerinnen und Entwickler: `vivodepot.html` und `vivodepot-lesen.html` werden aus Quelldateien im Ordner `core-source/` zusammengesetzt.

### Behoben
- Lese-App: Ein QR-Code für einen Empfängerkreis, der mit sechs Wörtern verschlüsselt ist, öffnet sich auch, wenn die Wörter mit Leerzeichen oder großgeschrieben eingegeben werden.
- Auf schmalen Bildschirmen laufen Aufgabenzeilen mit einer eigenen, breiteren Schrift nicht mehr über den Rand. Bei vergrößertem Textabstand gilt das auch für die Beschriftungen der unteren Leiste.
- Für Entwicklerinnen und Entwickler: Modul-Schemas mit dem Feld `appVersion` beschreiben es als ganze Zahl ab 1. Wo sie bisher Text verlangten, wies die Anwendung ein solches Modul ab.

### Sicherheit
- VD-SEC-087 (hoch): Behoben in v1121.
  Fehler: Hatten Sie den Zugang eines Empfängerkreises entfernt oder sein Passwort ersetzt, konnte das Zusammenführen mit einer älteren Datei den alten Zugang zurückbringen. Betroffen sind Fassungen vor v1121.
  Behebung: Ein entfernter Zugang bleibt entfernt. Unterscheiden sich die Zugänge, gilt der zuletzt eingerichtete. Die Anwendung nennt den Empfängerkreis.
  Abhilfe: Auf v1121 aktualisieren und nach einem früheren Zusammenführen die Zugänge der Empfängerkreise prüfen.
- VD-SEC-088 (hoch): Behoben in v1121.
  Fehler: Das PDF für einen Empfängerkreis konnte mehr nennen, als der Kreis bekommt, zum Beispiel „ausdrücklich keine“, ein Ablaufdatum oder den Namen einer Datei. Betroffen sind Fassungen vor v1121.
  Behebung: Das PDF zeigt nur, was für den Empfängerkreis freigegeben ist.
  Abhilfe: Auf v1121 aktualisieren und betroffene PDF neu erstellen. Bereits weitergegebene Dateien ändern sich dadurch nicht.
- VD-SEC-089 (hoch): Behoben in v1121.
  Fehler: Eine Anfrage konnte weiter als geprüft gelten, obwohl ihr Zertifikat inzwischen abgelaufen oder widerrufen war. Betroffen sind Fassungen vor v1121.
  Behebung: Die Anwendung prüft die Anfrage, wenn Sie sie öffnen, und noch einmal, bevor Sie antworten. Eine abgelaufene Anfrage lässt sich nicht mehr beantworten.
  Abhilfe: Auf v1121 aktualisieren und offene Anfragen vor dem Antworten noch einmal öffnen.
- VD-SEC-090 (kritisch): Behoben in v1121.
  Fehler: Depot-Dateien aus sehr frühen Fassungen enthielten neben dem verschlüsselten Depot einen Auszug für den Notfall, unverschlüsselt. Darin konnten Name, Geburtsdatum und Angaben zur Gesundheit stehen, zum Beispiel Allergien, Medikamente und Diagnosen. Er blieb beim Speichern stehen. Betroffen sind Fassungen vor v1121.
  Behebung: Beim nächsten Speichern entfällt der Auszug.
  Abhilfe: Auf v1121 aktualisieren, eine solche Datei öffnen und eine Sicherungskopie erstellen. Die neue Datei enthält den Auszug nicht. Die bisherige Datei enthält ihn weiter, wenn sie nicht überschrieben wurde, ebenso ältere Kopien; nicht mehr benötigte Dateien löschen.
- VD-SEC-091 (hoch): Behoben in v1121.
  Fehler: Die Lese-App konnte Inhalte als signiert anzeigen, die die Signatur nicht umfasst. Betroffen sind Fassungen vor v1121.
  Behebung: Als signiert zeigt die Lese-App nur noch, was die Signatur umfasst. Felder aus einer Vorlage, die sie nicht umfasst, stehen in einem eigenen Abschnitt als „Nicht prüfbar“.
  Abhilfe: Die Lese-App aus v1121 verwenden und Dateien, bei denen es auf die Prüfung ankommt, damit noch einmal öffnen.
- VD-SEC-092 (mittel): Behoben in v1121.
  Fehler: Die Lese-App konnte Namen von Personen aus einer als sensibel markierten Spalte anzeigen. Betroffen sind Fassungen vor v1121.
  Behebung: Die Lese-App hält diese Namen zurück und sagt das.
  Abhilfe: Die Lese-App aus v1121 verwenden.
- VD-SEC-093 (hoch): Behoben in v1121.
  Fehler: Beim Importieren eines Depots in ein bereits benutztes Depot konnte die Markierung „sensibel“ verloren gehen. Die Angabe stand danach ungeschützt im Depot. Betroffen sind Fassungen vor v1121.
  Behebung: Die Markierung bleibt an der Angabe.
  Abhilfe: Auf v1121 aktualisieren und nach einem früheren Import prüfen, ob sensible Angaben markiert sind.
- VD-SEC-094 (hoch): Behoben in v1121.
  Fehler: Beim Blatt für einen Arzttermin waren Diagnosen, Allergien und Medikamente schon ausgewählt, auch wenn Sie sie als sensibel markiert hatten. In der JSON-Datei dazu fehlten sie, obwohl das Blatt sie nannte. Betroffen sind Fassungen vor v1121.
  Behebung: Was Sie als sensibel markiert haben, ist nicht mehr vorausgewählt. Datei und Blatt enthalten dieselben Angaben.
  Abhilfe: Auf v1121 aktualisieren und eine solche Datei bei Bedarf neu erstellen. Bereits weitergegebene Dateien ändern sich dadurch nicht.
- VD-SEC-095 (hoch): Behoben in v1121.
  Fehler: Hielten Sie einen Eintrag ganz zurück, konnte der Datensatz eines zugehörigen Dokuments einem Empfängerkreis trotzdem zeigen, dass es den Eintrag gibt, auch seine Art, seinen Namen und sein Datum. Betroffen sind Fassungen vor v1121.
  Behebung: Fehlt der Eintrag für den Kreis, fehlt auch dieser Hinweis.
  Abhilfe: Auf v1121 aktualisieren und die Dateien für Empfängerkreise neu erstellen. Bereits weitergegebene Dateien ändern sich dadurch nicht.
- VD-SEC-096 (hoch): Behoben in v1121.
  Fehler: Hielten Sie alle Angaben eines Eintrags zurück, blieb in Dateien und PDF eine leere Zeile stehen. Daran war zu erkennen, dass es den Eintrag gibt. Betroffen sind Fassungen vor v1121.
  Behebung: Eine Zeile, von der nichts übrig ist, fehlt jetzt. Halten Sie alle Angaben einer Liste zurück, steht die Liste vor dem Senden unter dem, was zurückbleibt. Das PDF eines Bereichs nennt sie weiter als zurückgehalten, ohne Angaben daraus.
  Abhilfe: Auf v1121 aktualisieren und betroffene Dateien neu erstellen. Bereits weitergegebene Dateien ändern sich dadurch nicht.
- VD-SEC-097 (hoch): Behoben in v1121.
  Fehler: Hat Ihr Depot ein Sub-Depot, konnten nach dem Speichern Angaben zu Situationen in dem Teil fehlen, den ein Empfängerkreis mit eigenem Passwort bekommt. Betroffen sind Fassungen vor v1121.
  Behebung: Der Teil für den Empfängerkreis nimmt seine Angaben aus dem Depot, zu dem er gehört.
  Abhilfe: Auf v1121 aktualisieren. Jedes Depot, das einen Empfängerkreis mit eigenem Passwort hat, einmal öffnen und darin eine Sicherungskopie erstellen, auch Sub-Depots. Bereits weitergegebene Dateien ändern sich dadurch nicht.
- VD-SEC-098 (hoch): Behoben in v1121.
  Fehler: Eine neu angelegte Person konnte verschwinden, wenn Sie danach eine leere Zeile in einer anderen Liste verließen. Betroffen sind Fassungen vor v1121.
  Behebung: Die Person bleibt.
  Abhilfe: Auf v1121 aktualisieren und Einträge prüfen, in denen Name oder Telefonnummer einer Person fehlt.
- VD-SEC-099 (hoch): Behoben in v1121.
  Fehler: Nach einem Wechsel des Depots konnte Ihre Bestätigung, dass die Datei angekommen ist, das falsche Depot als gesichert markieren. Betroffen sind Fassungen vor v1121.
  Behebung: Die Bestätigung gilt für das Depot, zu dem die Datei gehört.
  Abhilfe: Auf v1121 aktualisieren und von jedem Depot eine Sicherungskopie erstellen.
- VD-SEC-100 (hoch): Behoben in v1121.
  Fehler: Lauteten zwei Angaben beim Zusammenführen gleich und unterschieden sich trotzdem, zum Beispiel im Code, fiel eine ohne Rückfrage weg. Betroffen sind Fassungen vor v1121.
  Behebung: Die Anwendung behält beide Angaben, zum Beispiel beide Codes, oder fragt.
  Abhilfe: Auf v1121 aktualisieren und nach einem früheren Zusammenführen die Angaben mit einer früheren Sicherung vergleichen.
- VD-SEC-101 (hoch): Behoben in v1121.
  Fehler: Konnte die Anwendung die gewählte Datei vor dem Speichern nicht lesen, hielt sie sie für leer und überschrieb sie ohne Rückfrage, auch wenn darin ein neuerer Stand von einem anderen Gerät lag. Betroffen sind Fassungen vor v1121.
  Behebung: Die Anwendung fragt vorher. Das automatische Speichern überschreibt eine solche Datei nicht.
  Abhilfe: Auf v1121 aktualisieren. Wenn Sie dieselbe Datei auf mehreren Geräten benutzen, die Angaben mit dem Stand auf dem anderen Gerät vergleichen.
- VD-SEC-102 (hoch): Behoben in v1121.
  Fehler: Ein Datum für Ablauf oder Beginn, das die Anwendung beim Importieren nicht lesen konnte, ging verloren und löschte ein vorhandenes. Betroffen sind Fassungen vor v1121.
  Behebung: Es bleibt als Text gespeichert, bis Sie ein Datum eintragen.
  Abhilfe: Auf v1121 aktualisieren und nach einem früheren Import die Datumsangaben prüfen.
- VD-SEC-103 (hoch): Behoben in v1121.
  Fehler: Entfernten Sie eine Erweiterung, fügten sie wieder hinzu und entfernten sie erneut, ohne das Depot dazwischen neu zu öffnen, blieb die ältere Angabe erhalten, und die neuere ging verloren. Betroffen sind Fassungen vor v1121.
  Behebung: Die neuere Angabe bleibt, eine abweichende ältere steht in der Notiz.
  Abhilfe: Auf v1121 aktualisieren und Angaben zu Erweiterungen prüfen, die Sie mehrmals entfernt haben.
- VD-SEC-104 (hoch): Behoben in v1121.
  Fehler: Was Sie während des Speicherns eingaben, galt als gespeichert, stand aber nicht in der Datei. Betroffen sind Fassungen vor v1121.
  Behebung: Solche Eingaben gelten als ungespeichert, bis sie geschrieben sind.
  Abhilfe: Auf v1121 aktualisieren und prüfen, ob Angaben im Depot stehen, die Sie während eines Speicherns eingegeben haben.
- VD-SEC-105 (hoch): Behoben in v1121.
  Fehler: Beim Importieren einer Datei mit einzelnen Angaben aus einem anderen Depot fehlte der Name einer Institution, zum Beispiel der Bank, der Krankenkasse oder des Arbeitgebers, ohne Meldung. Betroffen sind die Fassungen ab v1077 vor v1121.
  Behebung: Der Name wird bei einer solchen Datei mit importiert. Enthält die Datei keinen, nennt die Vorschau das Feld.
  Abhilfe: Auf v1121 aktualisieren und fehlende Namen im Depot eintragen. Oder die Datei noch einmal importieren und in der Vorschau die Angabe mit dem Namen auswählen.
- VD-SEC-106 (hoch): Behoben in v1121.
  Fehler: Hatten beide Fassungen dieselbe Angabe geändert, sagte das Kästchen beim Zusammenführen nicht, welche Fassung es übernimmt. Sie konnten ohne Auswahl weitergehen, dann entfiel eine der beiden Angaben. Betroffen sind Fassungen vor v1121.
  Behebung: Die Auswahl nennt jetzt die beiden Fassungen, zum Beispiel „auf diesem Gerät“ und „in dieser Datei“. Fragt die Anwendung, weil beide Fassungen die Angabe geändert haben, geht es erst nach einer Auswahl weiter. Hat eine Fassung sie geleert und die andere sie geändert, ist die geänderte vorausgewählt; Sie können das ändern.
  Abhilfe: Auf v1121 aktualisieren und nach einem früheren Zusammenführen die Angaben im Depot prüfen.
- VD-SEC-107 (hoch): Behoben in v1121.
  Fehler: Das Geschlecht, das Sie bei einer Person eingaben, wurde ohne Meldung nicht gespeichert, weder beim Anlegen noch beim Ändern. Betroffen sind die Fassungen ab v1077 vor v1121.
  Behebung: Das Geschlecht wird gespeichert.
  Abhilfe: Auf v1121 aktualisieren und die Angabe bei den betroffenen Personen neu eintragen.

## [v1.0.1118] – 2026-12-27

### Geändert
- Die Einzelheiten zu einem Eintrag, zum Beispiel zu einem Medikament, lassen sich jetzt auch in der Liste der Einträge ausfüllen.
- Beim Öffnen einer Datei fragt die Anwendung nur noch nach einem Stand auf dem Gerät, wenn er zum selben Depot gehört. Hat dieser Stand ein anderes Passwort als die Datei, fragt sie danach.
- Eine Datei, die mit v1118 gespeichert wurde, öffnen ältere Fassungen nur zum Lesen.
- Angaben, die frühere Fassungen in der Datei gespeichert, aber nicht angezeigt haben, stehen jetzt einmal bei der Person unter „Weitere Angaben“. Dieses Feld ist danach als sensibel markiert.
- Weitergaben mit einer Vereinbarung nennen unter „Weitergaben“, wenn nichts gesendet oder exportiert wurde oder der Empfang offen ist: „nicht bestätigt“, „Dokument nicht angenommen“, „Dokument nicht gesendet“ oder „Nicht exportiert“.
- Für Entwicklerinnen und Entwickler: Ein Format-Modul kann Name und Geburtsdatum verlangen (`needsIdentity`). Fehlen sie oder sind sie nicht freigegeben, entsteht keine Datei, und die Anwendung nennt den Grund.
- Für Entwicklerinnen und Entwickler: Ein eigenes Produkt lässt sich mit einer Rezeptdatei bauen, die außerhalb des Repositorys liegen kann. DEVELOPING.md beschreibt den Weg.

### Behoben
- Import: Wird dieselbe eigene Datei zweimal importiert, entstehen keine doppelten Einträge mehr.
- Import aus FHIR: Eine Angabe wie „keine Allergien bekannt“ wird nicht mehr als Allergie eingetragen. Die Vorschau bietet sie als „Ausdrücklich keine Allergien“ an, wenn dazu kein Eintrag vorhanden ist.
- Fristen an Feldern, das Ende der Notvertretung und Nachweise mit einem Datum ohne Uhrzeit gelten jetzt bis zum Ende des letzten Tages. Bisher konnten sie an diesem Tag schon als abgelaufen erscheinen.
- Öffnet eine Person Ihr Depot mit einem eigenen Passwort, sieht sie jetzt auch Notfallkontakt, Hausarztpraxis und Vollmachten ihres Bereichs, sobald Sie die Depot-Datei mit v1118 gespeichert haben. Bisher konnten sie dort fehlen. Geschützte Angaben fehlen dort weiterhin.
- Ist die Frist für die Datei eines Kindes im Pod abgelaufen, nennt die Anwendung das Datum und bietet einen anderen Ort an.

### Sicherheit
- VD-SEC-076 (hoch): Behoben in v1118.
  Fehler: Fragte eine Anfrage nach einer noch leeren Liste, zum Beispiel nach Ausweisen, oder ergänzten Sie eine solche Liste unter „Selbst zusammenstellen“, wurden die Eingaben für den ersten Eintrag angezeigt, aber ohne Meldung nicht gespeichert. Betroffen sind die Fassungen ab v943 vor v1118.
  Behebung: Dort steht jetzt der Knopf „Hinzufügen“. Er öffnet ein Fenster, in dem Sie den Eintrag speichern.
  Abhilfe: Auf v1118 aktualisieren und Angaben, die Sie dort in eine leere Liste eingegeben haben, im Depot prüfen.
- VD-SEC-077 (hoch): Behoben in v1118.
  Fehler: Zeigte das Formular eine Angabe nach einer geänderten Antwort nicht mehr, konnte ein daraus erstelltes Dokument sie weiter nennen, auch Namen. Betroffen sind Fassungen vor v1118.
  Behebung: Ein Dokument nennt keine Angabe mehr, die das Formular verbirgt. Das gilt auch in der Lese-App.
  Abhilfe: Auf v1118 aktualisieren und betroffene Dokumente neu erstellen. Bereits weitergegebene Dateien ändern sich dadurch nicht.
- VD-SEC-078 (hoch): Behoben in v1118.
  Fehler: Dateien und QR-Codes für Empfängerkreise mit „Im Notfall (Krankenhaus)“ oder „Bei Pflege (Heimaufnahme)“ enthielten auch Einträge zu Testament und Erbvertrag, zum Beispiel den Ablageort. Auch mit einem eigenen Passwort für eine andere Person konnten diese Einträge lesbar sein. Die Auswahl nannte das nicht. Betroffen sind Fassungen vor v1118.
  Behebung: Diese Einträge sind dort nicht mehr enthalten.
  Abhilfe: Auf v1118 aktualisieren und die Dateien und QR-Codes für diese Empfängerkreise neu erstellen. Die Depot-Datei einmal speichern, wenn darin ein eigenes Passwort für eine andere Person eingerichtet ist. Bereits weitergegebene Dateien und QR-Codes ändern sich dadurch nicht.
- VD-SEC-079 (hoch): Behoben in v1118.
  Fehler: War eine gespeicherte Bedingung für Weitergaben nicht lesbar, etwa beschädigt, galt sie als nicht festgelegt, und Angaben wurden ohne sie weitergegeben. Betroffen sind die Fassungen ab v718 vor v1118.
  Behebung: Die Anwendung hält jede Weitergabe an, bis Sie die Bedingung neu wählen oder aufheben.
  Abhilfe: Auf v1118 aktualisieren und in den Einstellungen unter „Bedingung für Weitergaben“ prüfen, ob Ihre Bedingung noch gesetzt ist.
- VD-SEC-080 (hoch): Behoben in v1118.
  Fehler: War dasselbe Depot in zwei Fenstern offen, konnte ein Fenster beim Speichern Änderungen aus dem anderen ohne Rückfrage überschreiben. Öffneten Sie eine ältere Datei mit dem Wiederherstellungs-Code, konnte sie einen neueren Stand auf dem Gerät ohne Rückfrage ersetzen. Eine Erfolgsmeldung konnte erscheinen, obwohl nicht gespeichert wurde. Betroffen sind Fassungen vor v1118.
  Behebung: Die Anwendung prüft vor jedem Speichern, ob auf dem Gerät ein anderer Stand liegt. Sie überschreibt ihn nur, wenn Sie das ausdrücklich wählen. Eine Erfolgsmeldung erscheint erst, wenn geschrieben wurde.
  Abhilfe: Auf v1118 aktualisieren. Wenn Sie ein Depot in zwei Fenstern bearbeitet oder eine ältere Datei mit dem Wiederherstellungs-Code geöffnet haben, die Angaben im Depot prüfen.
- VD-SEC-081 (hoch): Behoben in v1118.
  Fehler: Kannte die Vorlage den gespeicherten Inhalt eines Auswahlfelds nicht, war das Feld leer, und das nächste Speichern löschte den Inhalt. Betroffen sind Fassungen vor v1118.
  Behebung: Der Inhalt bleibt ausgewählt, bis Sie etwas anderes wählen.
  Abhilfe: Auf v1118 aktualisieren und leere Auswahlfelder mit einer früheren Sicherung vergleichen.
- VD-SEC-082 (hoch): Behoben in v1118.
  Fehler: Hatte ein Zusatzfeld in einer importierten Datei eine andere Form als im Depot, konnte der Import den Inhalt ohne Rückfrage ersetzen. Lautete eine Angabe in Datei und Depot gleich und unterschied sich trotzdem, zum Beispiel im Code, wurde die Angabe der Datei nicht übernommen und nicht genannt. Betroffen sind Fassungen vor v1118.
  Behebung: Die Vorschau fragt nach oder nennt das Feld als nicht übernommen. Ohne Ihre Wahl bleibt der Inhalt im Depot.
  Abhilfe: Auf v1118 aktualisieren, Zusatzfelder nach einem Import mit einer früheren Sicherung vergleichen und die Datei bei Bedarf noch einmal importieren.
- VD-SEC-083 (hoch): Behoben in v1118.
  Fehler: An drei Stellen gingen Eingaben ohne Meldung verloren. Beim Beantworten einer Anfrage, wenn Sie direkt in das nächste Feld tippten. Bei Fragen zu einem Eintrag, wenn der Text oder der Empfänger fehlte oder Sie zwischendurch eine neue Institution anlegten (ab v1047). Beim Abgeben eines Sub-Depots stand statt eines geänderten Empfängers der vorgeschlagene Name im Eintrag. Betroffen sind Fassungen vor v1118.
  Behebung: Die Eingaben bleiben stehen, und beim Abgeben wird der eingegebene Empfänger gespeichert.
  Abhilfe: Auf v1118 aktualisieren, Angaben aus Anfragen und Fragen zu Einträgen im Depot prüfen, bei abgegebenen Sub-Depots auch den Empfänger.
- VD-SEC-085 (hoch): Behoben in v1118.
  Fehler: Das Prüfwerkzeug für heruntergeladene Produktdateien (`tools/pruefsatz-pruefen.js` im öffentlichen Repository) konnte eine veränderte Datei ab Fassung v1117 als gültig melden. Betroffen ist das Werkzeug ab v1101 vor v1118. Die Anwendung selbst und die Prüfsummen in SECURITY.md sind nicht betroffen.
  Behebung: Das Werkzeug prüft jetzt auch das Release-Manifest in der Datei.
  Abhilfe: Das Werkzeug aus v1118 verwenden und Dateien ab Fassung v1117, die Sie nur mit einem älteren Werkzeug geprüft haben, noch einmal prüfen.
- VD-SEC-086 (hoch): Behoben in v1118.
  Fehler: Dateien der Exporte „Angaben für Behörden“ und „Angaben zu Verwaltung und Behörden“ konnten angeben, dass es eine weitere Wohnung gibt, obwohl alle Angaben dazu als sensibel zurückgehalten wurden. Die Angaben selbst standen nicht darin. Betroffen sind die Fassungen ab v1077 vor v1118, beim Export „Angaben zu Verwaltung und Behörden“ ab v1094.
  Behebung: Werden alle Angaben zurückgehalten, nennt die Datei auch die weitere Wohnung nicht mehr.
  Abhilfe: Auf v1118 aktualisieren. Bereits weitergegebene Dateien ändern sich dadurch nicht.

## [v1.0.1117] – 2026-12-26

### Geändert
- **Neuer Aufbau der Anwendung:** Sprachen, Inhalte, Rechtsräume, Gestaltung und Ausgabeformate liegen jetzt in eigenen Modulen. Das Programm selbst enthält davon keine festen Texte mehr. Eine automatische Prüfung achtet darauf, dass es so bleibt. Vorhandene Depots lassen sich weiter öffnen.
- Beim Öffnen einer älteren Datei werden Angaben, die inzwischen ein anderes Feld haben, diesem Feld zugeordnet. Weicht eine Angabe von einer vorhandenen ab oder passt sie zu keinem Eintrag eindeutig, steht sie in der Regel mit ihrer Bezeichnung bei der Person unter „Weitere Angaben“. Dieses Feld ist danach als sensibel markiert, bis es neu freigegeben wird. Die Lese-App ändert eine ältere Datei nicht. Kann sie eine Angabe keinem Feld zuordnen, steht bei „Weitere Angaben“ der Hinweis „Hinterlegt, nur mit Freigabe sichtbar“.
- Fristen an einzelnen Feldern, die Gültigkeit von Angaben und Links und das Datum auf der Kopie einer Antwort stehen in der Schreibweise der gewählten Sprache. Bisher standen sie dort als Jahr-Monat-Tag. In Exporten für andere Programme ändert sich das Datum nicht.
- Wo Dokumentnamen bei den Prüfterminen und Vorschläge für Ablageorte alphabetisch stehen, gelten die Regeln der gewählten Sprache. Bisher galt die Sprache des Browsers.
- Studio: Einrichtungen mit einem Namen in griechischer, kyrillischer, georgischer, arabischer oder hebräischer Schrift bekommen eine eigene Kennung. Bisher bekamen solche Einrichtungen im selben Land dieselbe.
- Aussteller: Zum Ausstellen gehört ein Verzeichnis der Institutionen. Es wird einmal angelegt und nach jedem Ausstellen als Datei gespeichert. Beim nächsten Mal die zuletzt gespeicherte Datei auswählen. Ist eine Anbieter-ID dort schon mit einem anderen Schlüssel eingetragen, wird sie abgelehnt. Ein neuer Schlüssel derselben Institution wird beim einzelnen Ausstellen ausdrücklich bestätigt.
- Viele Texte in den Dialogen zum Exportieren und einige beim Importieren sind neu formuliert. Sie verwenden jetzt die Wörter auswählen, exportieren und importieren. Vor dem Export steht zum Beispiel „Wählen Sie aus, was exportiert wird.“
- Wenn Sie einen Bereich, einen Anlass oder eine eigene Auswahl exportieren, stehen nicht ausgewählte Angaben im Dialog unter „Nicht exportiert“ (bisher „Nicht mitgeschickt“). Angaben, die ein Format nicht abbilden kann, sind dort mit „in diesem Format nicht möglich“ gekennzeichnet. Am Ende des Dialogs steht, wie viele Angaben ausgewählt und nicht ausgewählt sind.
- „Selbst zusammenstellen“ hat neue Beschriftungen: Die beiden Listen heißen „Ausgewählt“ (bisher „Das geht mit“) und „Verfügbare Angaben“ (bisher „Angebot“). Die Knöpfe heißen „Hinzufügen“ und „Entfernen“ (bisher „Aufnehmen“ und „Wieder weg“). Der Knopf zum Speichern einer Zusammenstellung heißt „Speichern“ (bisher „Behalten“). Der Satz unter dem Suchfeld entfällt.
- Auch die Hilfe zum Exportieren, zum Weitergeben und zu besonders geschützten Angaben sagt jetzt, was exportiert wird und was nicht.
- Viele Fehlermeldungen in der Anwendung, im Studio, auf der Seite „An eine Stelle senden“ und in der Pod-Brücke sind neu formuliert, ebenso die Meldung der Lese-App, wenn sich ein PDF nicht erstellen lässt. Bisher standen dort interne Kürzel oder technische Meldungen.
- Entfernen Sie eine Person, die noch verwendet wird, steht über den betroffenen Stellen jetzt „Nach dem Entfernen fehlt der Name hier:“.
- Pod-Brücke: Die Rückfrage beim Abmelden ist kürzer. Sie nennt die Zahl der Dateien, die noch in Ihrem Pod liegen, und spricht vom Löschen statt vom Zurücknehmen. Löschen können Sie die Dateien dort, wenn Sie Ihren Speicher bestätigt haben.
- Die Anzeige der Passwortstärke erkennt Groß- und Kleinbuchstaben jetzt in jeder Schrift, zum Beispiel auch in der griechischen. Bisher zählten als Buchstaben nur a bis z, die Umlaute und ß. Ein Passwort mit anderen Buchstaben kann deshalb eine andere Stufe zeigen als bisher. Das gilt auch für neue Passwörter bei Weitergaben: Dort wird nur die Stufe „stark“ angenommen. Bestehende Weitergaben öffnen wie bisher.
- Studio: Antragsdateien für Herausgeber haben eine neue Fassung. Bisherige Antragsdateien werden weiter gelesen. Ältere Fassungen des Studios können neue Antragsdateien nicht lesen.
- Vorgeschlagene Dateinamen und die Bezeichnung der Dateiart im Speicherdialog stehen jetzt in der Sprache der Anwendung. Bisher waren einige davon immer deutsch. Das gilt auch für Dateinamen im Studio und in der Lese-App. Die deutschen Bezeichnungen bleiben gleich. Trägt ein Depot das Erscheinungsbild einer Einrichtung, beginnen auch die Namen von Freigabe-Dateien mit dem Namen dieser Einrichtung.
- Beim Importieren und Vergleichen stehen Angaben in den Anführungszeichen der gewählten Sprache. Bisher waren es immer die deutschen.
- Beim Importieren eines europäischen Bildungsnachweises mit Titel in mehreren Sprachen wird der Titel in der Sprache der Anwendung übernommen, wenn er in dieser Sprache vorliegt. Bisher hatte Deutsch Vorrang. Bereits importierte Nachweise behalten ihren Titel.
- Studio: Einige Schaltflächen und Meldungen, die bisher immer deutsch waren, stehen jetzt in der gewählten Sprache.
- Lese-App: Bei Vorsorgedokumenten steht die Angabe „vorhanden“ jetzt in der gewählten Sprache. Bisher war sie immer deutsch.
- Die Übersicht vor dem PDF des ganzen Depots und vor dem PDF eines Bereichs nennt jetzt auch Personen und Dokumente. Vor der Kalenderdatei steht neu eine Übersicht der Termine. Geschützte Einträge sind nicht vorausgewählt. Geschützte Dokumente und als „Privat“ markierte Personen sind gekennzeichnet.
- Vor dem Export der Patientenkurzakte stehen auch Anschrift, Geschlecht und Vorsorgedokumente mit den Bevollmächtigten zur Wahl.
- Die Lese-App zeigt Angaben aus älteren Dateien in dem Bereich, in dem sie in der Datei stehen.
- Beim Öffnen eines Depots vergleichen Anwendung und Lese-App die Module darin mit einer signierten Liste der mitgelieferten Module.

### Behoben
- Beim Öffnen einer älteren Datei wurden abweichende Angaben in einigen Fällen überschrieben oder entfernt, zum Beispiel bei Testament, Vorsorgevollmacht und Krisenvorsorge. In diesen Fällen bleiben sie jetzt erhalten. Angaben, die eine frühere Fassung bereits entfernt und gespeichert hat, werden nicht wiederhergestellt.
- Vorlagen: Feldnamen können in jeder Schrift stehen. Zwei Felder einer Vorlage mit verschiedenen Namen haben im Depot jeweils einen eigenen Platz.
- Ein Datum, das es im Kalender nicht gibt, zum Beispiel der 30. Februar, wird jetzt auch in Listen abgelehnt. Ein solches Geburtsdatum wird beim Importieren aus FHIR-, vCard- und XMeld-Dateien und aus Geburtsurkunden nach XPersonenstand nicht mehr übernommen.
- Studio: Die Vorprüfung gibt für Erscheinungsbilder mit Logo wieder ein Ergebnis. Bisher stand dort, dass das Studio diese Art nicht vorab prüft. Bricht die Vorprüfung ab, nennt sie die Angabe, bei der sie abgebrochen ist, und den nächsten Schritt. Lässt sich die Angabe nicht bestimmen, steht das dort.
- Einträge einer Liste, deren Felder direkt im Bereich stehen, lassen sich wieder entfernen. Der Knopf „Entfernen“ war dort nicht sichtbar.
- Beim Import aus der alten Vivodepot-App (Beta-Version) konnten Angaben ohne Meldung fehlen, zum Beispiel eine zweite, abweichende Nummer oder ein eigener Text zu einer Ja/Nein-Frage. Bei einem neuen Import stehen solche Angaben im passenden Bereich oder im Feld „Weitere Angaben“. In bereits importierten Depots fehlen sie weiterhin; Sie finden sie in der alten Datei.
- Enthielt die Datei aus der alten Vivodepot-App Impfungen, brach der Import ab, nachdem ein Teil der Angaben schon gespeichert war. Das ist behoben. Bricht ein Import ab, bleibt das Depot jetzt, wie es war.
- Einstellungen, „Bedingung für Weitergaben“: Kennt die Anwendung eine gespeicherte Bedingung nicht, bleibt sie ausgewählt. Bisher stand dort „Keine“, und eine Änderung der Ausweichbedingung löschte sie.
- Dateien aus einer früheren Fassung öffneten sich erst nach langer Wartezeit, wenn sie ein zusätzliches, nicht verwendetes Sprachmodul enthielten. Das ist behoben.
- Notfallkarte: Eine Liste von Notfallkontakten, die länger als eine Seite ist, wird jetzt auf der nächsten Seite fortgesetzt. Bisher konnte sie unten aus dem Blatt laufen. In anderen PDF-Dokumenten wird ein sehr langer Name im Kopf jetzt umbrochen, und ein Tabelleneintrag, der länger als eine Seite ist, wird auf der nächsten Seite fortgesetzt. Bisher konnten sie aus dem Blatt laufen.
- Beim Zusammenführen zweier Fassungen des Depots konnten Dokumente, Empfängerkreise, Messwerte und weitere Angaben ohne Meldung verloren gehen, wenn sie nur in einer Fassung standen. Messwerte übernimmt die Anwendung jetzt aus beiden Fassungen, bei Dokumenten und Empfängerkreisen fragt sie nach.
- Nach dem Ablegen eines Dokuments oder dem Anlegen einer Person sichert die Anwendung die Änderung wie jede andere Eingabe. Bisher konnte der Eintrag beim Schließen verloren gehen.
- Das PDF des ganzen Depots enthält die ausgewählten Personen. „Vollständiger Auszug“ steht dort nur, wenn nichts fehlt.
- Beim Importieren ging eine Zeile der Vorsorgedokumente ohne Meldung verloren, wenn sie sich von einer vorhandenen nur in einer Person, einer Institution oder einem Dokument unterschied. Solche Zeilen werden jetzt übernommen.
- Beim Importieren des Medikationsplans fehlten Angaben zur Einnahme, zum Beispiel der Wochentag einer wöchentlichen Dosis, die Einheit oder „Bedarfsmedikation“. Eine wöchentliche Dosis konnte deshalb wie eine tägliche aussehen. Diese Angaben stehen jetzt in der Dosis. Allergien, Gewicht und Hinweiszeilen übernimmt der Import nicht. Die Vorschau nennt sie. Bitte importieren Sie einen früher importierten Plan erneut und vergleichen Sie die Einträge mit dem ausgedruckten Plan. Einen unveränderten Eintrag berichtigt der Import, wenn er ihn eindeutig zuordnen kann. Sonst bleibt der bisherige Eintrag stehen, und der Eintrag aus dem Plan kommt dazu, zum Beispiel wenn ein Medikament mehrmals im Plan steht oder Sie den Eintrag geändert haben. Bitte löschen Sie dann den Eintrag, der nicht mit dem Plan übereinstimmt.
- Beim Importieren von Medikamenten aus einer Patientenkurzakte oder einem anderen Gesundheitsdokument im Format FHIR fehlten Angaben, die nicht im Text der Dosierung standen, zum Beispiel Häufigkeit, Wochentag, „bei Bedarf“ oder Höchstmenge. Sie stehen jetzt in der Dosis. Bitte prüfen Sie bei früher importierten Medikamenten die Angaben zur Einnahme.
- Zwei Fassungen eines Depots zusammenführen: Bricht der Vorgang ab, wird keine Angabe übernommen, und die Anwendung meldet es. Bisher konnte ein Teil schon übernommen sein. Was eine der beiden Fassungen zurückhält, zum Beispiel mit der Markierung „Privat“, kann danach trotzdem zurückgehalten sein.
- Übersetzt ein geprüftes Sprachmodul auch den Vermerk über seine Prüfung, steht dieser Vermerk nur noch einmal hinter jedem betroffenen Satz. Bisher stand er dort sehr oft, und ein PDF zu einem Anlass konnte mehrere Seiten länger werden.
- Beim Passwort „computer“ steht wieder der Hinweis, dass es verbreitet ist.

### Sicherheit
- VD-SEC-058 (hoch), Ergänzung: Behoben in v1117 (Lese-App).
  Fehler: Die Behebung aus v1101 wirkte in der Lese-App nicht. Stand eine geschützte Angabe in der Datei noch in ihrem früheren Bereich, konnte ein Dokument aus der Lese-App sie ohne Freigabe enthalten. Betroffen sind die Fassungen der Lese-App ab v1077 vor v1117.
  Behebung: Die Lese-App schützt eine solche Angabe jetzt wie im neuen Bereich.
  Abhilfe: Lese-App v1117 verwenden. Bereits weitergegebene Dokumente ändern sich dadurch nicht.
- VD-SEC-059 (hoch): Behoben in v1117.
  Fehler: Namensteile, die im Export-Dialog nicht ausgewählt waren, konnten trotzdem in der Ausgabe stehen, zum Beispiel in der Fußzeile eines PDFs. Betroffen sind die Fassungen vor v1117.
  Behebung: Die Auswahl gilt jetzt auch für Fußzeile, Absender und Identitätsnachweis und für PDFs, die erst nach dem Export-Dialog entstehen.
  Abhilfe: Auf v1117 aktualisieren. Bereits weitergegebene Dateien ändern sich dadurch nicht.
- VD-SEC-061 (hoch): Behoben in v1117.
  Fehler: In Dokumenten für eine vertretene Person konnte der Name der vertretenden Person stehen, ohne dass vorher danach gefragt wurde. Betroffen sind die Fassungen vor v1117.
  Behebung: Die Anwendung fragt vor dem Export von Dokumenten, ob dieser Name als vertretende Person erscheinen soll. Antworten auf Anfragen nennen die vertretende Person weiterhin, damit klar ist, wer antwortet.
  Abhilfe: Auf v1117 aktualisieren. Bereits weitergegebene Dateien ändern sich dadurch nicht.
- VD-SEC-062 (hoch): Behoben in v1117.
  Fehler: Im PDF des ganzen Depots oder eines Bereichs, in Antworten und in Situationsblättern konnte der Name einer als „Privat“ markierten Person stehen. Das betraf Personen in Vorsorgedokumenten und Bevollmächtigte eines Kontos. In beiden Fällen konnte der Name auch in Datei, QR-Code und PDF für Empfängerkreise stehen, die nur einzelne Bereiche erhalten. Betroffen sind die Fassungen vor v1117.
  Behebung: Ohne Freigabe steht dort jetzt „Privat“. Notfallkarte und Notfall-Datei nennen Bevollmächtigte weiterhin mit Name und Telefonnummer.
  Abhilfe: Auf v1117 aktualisieren und die Depot-Datei einmal speichern, wenn darin ein eigenes Passwort für eine andere Person eingerichtet ist. Bereits weitergegebene Dateien und QR-Codes ändern sich dadurch nicht.
- VD-SEC-063 (hoch): Behoben in v1117.
  Fehler: Verweist ein Konto auf eine Bankvollmacht, konnte deren geschützter Ablageort ohne Freigabe im PDF der Finanzen oder des ganzen Depots stehen. Empfängerkreise, die nur einzelne Bereiche erhalten, konnten in Datei, QR-Code und PDF den Ablageort und weitere geschützte Angaben einer solchen Vollmacht bekommen. Betroffen sind die Fassungen vor v1117, bei Empfängerkreisen ab v797.
  Behebung: Geschützte Angaben der Vollmacht bleiben dort jetzt ohne Freigabe zurück.
  Abhilfe: Auf v1117 aktualisieren und die Depot-Datei einmal speichern, wenn darin ein eigenes Passwort für eine andere Person eingerichtet ist. Bereits weitergegebene Dateien und QR-Codes ändern sich dadurch nicht.
- VD-SEC-064 (mittel): Behoben in v1117.
  Fehler: Ein signiertes Modul eines anderen Herausgebers konnte ein Blatt mit der Kennung des Notfall-, Pflege- oder Bestattungsblatts mitbringen. Ein Empfängerkreis mit einem solchen Blatt konnte dann auch Angaben erhalten, die als sensibel gelten. Betroffen sind die Fassungen vor v1117.
  Behebung: Eine gleiche Kennung genügt dafür nicht mehr. Die Ausnahme für sensible Angaben gilt bei diesen drei Kennungen nur noch für die mitgelieferten Blätter.
  Abhilfe: Auf v1117 aktualisieren und die Depot-Datei einmal speichern, wenn darin ein eigenes Passwort für eine andere Person eingerichtet ist. Bereits weitergegebene Dateien und QR-Codes ändern sich dadurch nicht.
- VD-SEC-065 (mittel): Behoben in v1117.
  Fehler: Beim Export als KBV-Patientenkurzakte wurde Ihr eigener Text im Feld „Ablageort“ einer Vorsorgevollmacht ohne eigene Auswahl mit exportiert, auch wenn der Ablageort im Dialog unter „Nicht exportiert“ (bis v1110: „Nicht mitgeschickt“) stand. Betroffen sind die Fassungen ab v1077 vor v1117.
  Behebung: Der Text steht im Dialog jetzt als eigener Punkt. Er ist nicht vorausgewählt und wird nur exportiert, wenn Sie ihn auswählen.
  Abhilfe: Auf v1117 aktualisieren. Bereits weitergegebene Dateien ändern sich dadurch nicht.
- VD-SEC-066 (mittel): Behoben in v1117.
  Fehler: Beim Export als PDF mit Anhang wurden bestimmte Zeichen im Namen des Anhangs so übernommen, dass zusätzliche Einträge in das PDF gelangen konnten. Betroffen sind App und Studio in den Fassungen vor v1117 sowie die Lese-App in den Fassungen ab v1077 vor v1117.
  Behebung: Der Name des Anhangs wird in App, Studio und Lese-App jetzt nur noch als Text in das PDF geschrieben.
  Abhilfe: Auf v1117 aktualisieren. PDF-Dateien, die aus fremden Dateien, Antworten oder mit fremden Modulen entstanden sind, bei Bedarf neu exportieren.
- VD-SEC-067 (mittel): Behoben in v1117.
  Fehler: Hatten zwei Institutionen dieselbe Anbieter-ID und je ein gültiges Zertifikat, konnte eine signierte Anfrage der einen Institution Angaben aus der Vorlage der anderen zur Freigabe anbieten. Der Aussteller wies auf eine schon vergebene Anbieter-ID nicht hin. Betroffen sind die Fassungen vor v1117.
  Behebung: Die App unterscheidet Institutionen jetzt am Schlüssel ihres geprüften Zertifikats. Der Aussteller lehnt eine Anbieter-ID ab, die in seinem Verzeichnis der Institutionen mit einem anderen Schlüssel eingetragen ist; ein neuer Schlüssel derselben Institution wird beim einzelnen Ausstellen ausdrücklich bestätigt.
  Abhilfe: Auf v1117 aktualisieren. Wer Zertifikate ausstellt, legt im Aussteller einmal ein Verzeichnis der Institutionen an, lädt danach immer die zuletzt gespeicherte Datei und vergleicht früher vergebene Anbieter-IDs von Hand, weil sie darin zunächst fehlen.
- VD-SEC-068 (hoch): Behoben in v1117.
  Fehler: Als „Privat“ markierte Kontakte konnten mit Name und Telefonnummer in Situationsblättern und in Datei, QR-Code und PDF für Empfängerkreise stehen, die nur einzelne Bereiche erhalten. Betroffen sind die Fassungen vor v1117.
  Behebung: Solche Kontakte bleiben dort jetzt zurück. Wen Sie in einem anderen Feld selbst eintragen, zum Beispiel als Notfallkontakt, nennt die Ausgabe weiterhin.
  Abhilfe: Auf v1117 aktualisieren und die Depot-Datei einmal speichern, wenn darin ein eigenes Passwort für eine andere Person eingerichtet ist. Bereits weitergegebene Dateien und QR-Codes ändern sich dadurch nicht.
- VD-SEC-069 (hoch): Behoben in v1117.
  Fehler: Einige Exporte konnten Angaben enthalten, die im Export-Dialog nicht angeboten oder nicht ausgewählt waren, zum Beispiel Anschrift und Kontaktdaten von Bevollmächtigten in der Patientenkurzakte oder nicht ausgewählte Angaben in einem PDF und seinem Anhang. Betroffen sind die Fassungen vor v1117.
  Behebung: Anschrift und Kontaktdaten von Bevollmächtigten stehen jetzt im Export-Dialog zur Auswahl; was dort nicht ausgewählt ist, wird auch im PDF und in seinem Anhang nicht exportiert. Name und Geburtsdatum können in der Patientenkurzakte auch ohne Auswahl stehen.
  Abhilfe: Auf v1117 aktualisieren. Bereits weitergegebene Dateien ändern sich dadurch nicht.
- VD-SEC-070 (hoch): Behoben in v1117.
  Fehler: Empfängerkreise, die nur einzelne Bereiche erhalten, konnten die PDF eines importierten Gesundheitsdokuments bekommen, obwohl das Dokument selbst als sensibel zurückgehalten wurde. Datei und QR-Code nannten außerdem die Bezeichnungen aller ausgefüllten Felder, ohne deren Inhalt. Betroffen sind die Fassungen vor v1117.
  Behebung: Eine solche PDF gilt beim Importieren jetzt ebenfalls als sensibel; früher importierte markiert die Anwendung beim Öffnen des Depots, wenn sie sich eindeutig zuordnen lassen. Die Liste der ausgefüllten Felder nennt nur noch Felder, deren Inhalt enthalten ist.
  Abhilfe: Auf v1117 aktualisieren und die Depot-Datei einmal speichern, wenn darin ein eigenes Passwort für eine andere Person eingerichtet ist. Bereits weitergegebene Dateien und QR-Codes ändern sich dadurch nicht.
- VD-SEC-071 (hoch): Behoben in v1117.
  Fehler: Speicherte die Anwendung während eines Exports, konnte die Auswahl dieses Exports dauerhaft im Depot bleiben. Eine nur für diesen Export ausgewählte sensible Angabe war danach auch für spätere Weitergaben freigegeben. Betroffen sind die Fassungen vor v1117.
  Behebung: Die Auswahl eines Exports wird nicht mehr im Depot gespeichert.
  Abhilfe: Auf v1117 aktualisieren. Eine früher gespeicherte Auswahl bleibt im Depot: Prüfen Sie vor jedem Export, welche sensiblen Angaben schon ausgewählt sind. Bereits weitergegebene Dateien ändern sich dadurch nicht.
- VD-SEC-072 (niedrig): Behoben in v1117.
  Fehler: Beim Importieren eines ganzen Depots in ein leeres Depot konnten Module aus der Datei bis zum nächsten Öffnen wirksam sein, ohne dass Sie sie ausdrücklich übernommen hatten. Betroffen sind die Fassungen vor v1117.
  Behebung: Solche Module wirken erst, wenn Sie sie ausdrücklich übernehmen.
  Abhilfe: Auf v1117 aktualisieren.
- VD-SEC-073 (hoch): Behoben in v1117.
  Fehler: Dauerhaft als geschützt markierte Angaben konnten ohne Freigabe in Vorbereitungsauszügen stehen, zum Beispiel zur Beratungshilfe, Einträge einer als Ganzes geschützten Liste auch in Situationsblättern, Antworten und Dokumenten der Lese-App, Namensteile auch in der Notfall-Datei. Betroffen sind nur Depots mit einer solchen Markierung, zum Beispiel durch den Fehler in VD-SEC-071, in den Fassungen vor v1117.
  Behebung: Solche Angaben bleiben dort jetzt ohne Freigabe zurück.
  Abhilfe: Anwendung und Lese-App auf v1117 aktualisieren und Vorbereitungsauszüge vor dem Weitergeben auf Vollständigkeit prüfen. Bereits weitergegebene Dateien ändern sich dadurch nicht.
- VD-SEC-074 (hoch): Behoben in v1117.
  Fehler: War eine Schwangerschaft oder eine Weglaufgefährdung eingetragen und nicht freigegeben, nannte das PDF der Gesundheitsangaben oder des ganzen Depots trotzdem die Bezeichnung dieser Angabe. Schon daran war zu erkennen, dass sie eingetragen ist. Betroffen sind die Fassungen vor v1117.
  Behebung: Ohne Freigabe steht dort nur noch ein allgemeiner Vermerk ohne die Bezeichnung. Das gilt auch für den Geburtstermin und die Umstände.
  Abhilfe: Auf v1117 aktualisieren. Bereits weitergegebene Dateien ändern sich dadurch nicht.
- VD-SEC-075 (hoch): Behoben in v1117.
  Fehler: War der Widerspruch gegen die Notvertretung durch Ehegatten eingetragen, konnte die Notfall-Datei auch E-Mail-Adressen von Bevollmächtigten sowie Name und Telefonnummer des Ehegatten enthalten. Die Notfallkarte zeigte diese Angaben nicht. Betroffen sind die Fassungen vor v1117.
  Behebung: Der Widerspruch allein fügt diese Angaben nicht mehr hinzu.
  Abhilfe: Auf v1117 aktualisieren. Bereits weitergegebene Dateien ändern sich dadurch nicht.

## [v1.0.1115] – 2026-12-25

### Geändert
- Beim Öffnen einer älteren Datei werden Angaben, die inzwischen ein anderes Feld haben, diesem Feld zugeordnet. Weicht eine Angabe von einer vorhandenen ab oder passt sie zu keinem Eintrag eindeutig, steht sie in der Regel mit ihrer Bezeichnung bei der Person unter „Weitere Angaben“. Dieses Feld ist danach als sensibel markiert, bis es neu freigegeben wird. Die Lese-App ändert eine ältere Datei nicht. Kann sie eine Angabe keinem Feld zuordnen, steht bei „Weitere Angaben“ der Hinweis „Hinterlegt, nur mit Freigabe sichtbar“.
- Fristen an einzelnen Feldern, die Gültigkeit von Angaben und Links und das Datum auf der Kopie einer Antwort stehen in der Schreibweise der gewählten Sprache. Bisher standen sie dort als Jahr-Monat-Tag. In Exporten für andere Programme ändert sich das Datum nicht.
- Wo Dokumentnamen bei den Prüfterminen und Vorschläge für Ablageorte alphabetisch stehen, gelten die Regeln der gewählten Sprache. Bisher galt die Sprache des Browsers.
- Studio: Einrichtungen mit einem Namen in griechischer, kyrillischer, georgischer, arabischer oder hebräischer Schrift bekommen eine eigene Kennung. Bisher bekamen solche Einrichtungen im selben Land dieselbe.
- Aussteller: Zum Ausstellen gehört ein Verzeichnis der Institutionen. Es wird einmal angelegt und nach jedem Ausstellen als Datei gespeichert. Beim nächsten Mal die zuletzt gespeicherte Datei auswählen. Ist eine Anbieter-ID dort schon mit einem anderen Schlüssel eingetragen, wird sie abgelehnt. Ein neuer Schlüssel derselben Institution wird beim einzelnen Ausstellen ausdrücklich bestätigt.

### Behoben
- Beim Öffnen einer älteren Datei wurden abweichende Angaben in einigen Fällen überschrieben oder entfernt, zum Beispiel bei Testament, Vorsorgevollmacht und Krisenvorsorge. In diesen Fällen bleiben sie jetzt erhalten. Angaben, die eine frühere Fassung bereits entfernt und gespeichert hat, werden nicht wiederhergestellt.
- Vorlagen: Feldnamen können in jeder Schrift stehen. Zwei Felder einer Vorlage mit verschiedenen Namen haben im Depot jeweils einen eigenen Platz.
- Ein Datum, das es im Kalender nicht gibt, zum Beispiel der 30. Februar, wird jetzt auch in Listen abgelehnt. Ein solches Geburtsdatum wird beim Importieren aus FHIR-, vCard- und XMeld-Dateien und aus Geburtsurkunden nach XPersonenstand nicht mehr übernommen.
- Studio: Die Vorprüfung gibt für Erscheinungsbilder mit Logo wieder ein Ergebnis. Bisher stand dort, dass das Studio diese Art nicht vorab prüft. Bricht die Vorprüfung ab, nennt sie die Angabe, bei der sie abgebrochen ist, und den nächsten Schritt. Lässt sich die Angabe nicht bestimmen, steht das dort.

## [v1.0.1114] – 2026-12-24

### Geändert
- Vorgeschlagene Dateinamen und die Bezeichnung der Dateiart im Speicherdialog stehen jetzt in der Sprache der Anwendung. Bisher waren einige davon immer deutsch. Das gilt auch für Dateinamen im Studio und in der Lese-App. Die deutschen Bezeichnungen bleiben gleich. Trägt ein Depot das Erscheinungsbild einer Einrichtung, beginnen auch die Namen von Freigabe-Dateien mit dem Namen dieser Einrichtung.
- Beim Importieren und Vergleichen stehen Angaben in den Anführungszeichen der gewählten Sprache. Bisher waren es immer die deutschen.
- Beim Importieren eines europäischen Bildungsnachweises mit Titel in mehreren Sprachen wird der Titel in der Sprache der Anwendung übernommen, wenn er in dieser Sprache vorliegt. Bisher hatte Deutsch Vorrang. Bereits importierte Nachweise behalten ihren Titel.
- Studio: Einige Schaltflächen und Meldungen, die bisher immer deutsch waren, stehen jetzt in der gewählten Sprache.
- Lese-App: Bei Vorsorgedokumenten steht die Angabe „vorhanden“ jetzt in der gewählten Sprache. Bisher war sie immer deutsch.

### Behoben
- Die Anzeige der Passwortstärke zählt „computer“ wieder zu den verbreiteten Passwörtern.

## [v1.0.1113] – 2026-12-24

### Geändert
- Die Anzeige der Passwortstärke erkennt Groß- und Kleinbuchstaben jetzt in jeder Schrift, zum Beispiel auch in der griechischen. Bisher zählten als Buchstaben nur a bis z, die Umlaute und ß. Ein Passwort mit anderen Buchstaben kann deshalb eine andere Stufe zeigen als bisher. Das gilt auch für neue Passwörter bei Weitergaben: Dort wird nur die Stufe „stark“ angenommen. Bestehende Weitergaben öffnen wie bisher.
- Studio: Antragsdateien für Herausgeber haben eine neue Fassung. Bisherige Antragsdateien werden weiter gelesen. Ältere Fassungen des Studios können neue Antragsdateien nicht lesen.

### Behoben
- Notfallkarte: Eine Liste von Notfallkontakten, die länger als eine Seite ist, wird jetzt auf der nächsten Seite fortgesetzt. Bisher konnte sie unten aus dem Blatt laufen. In anderen PDF-Dokumenten wird ein sehr langer Name im Kopf jetzt umbrochen, und ein Tabelleneintrag, der länger als eine Seite ist, wird auf der nächsten Seite fortgesetzt. Bisher konnten sie aus dem Blatt laufen.

## [v1.0.1112] – 2026-12-24

### Geändert
- Viele Fehlermeldungen in der Anwendung, im Studio, auf der Seite „An eine Stelle senden“ und in der Pod-Brücke sind neu formuliert, ebenso die Meldung der Lese-App, wenn sich ein PDF nicht erstellen lässt. Bisher standen dort interne Kürzel oder technische Meldungen.
- Entfernen Sie eine Person, die noch verwendet wird, steht über den betroffenen Stellen jetzt „Nach dem Entfernen fehlt der Name hier:“.
- Pod-Brücke: Die Rückfrage beim Abmelden ist kürzer. Sie nennt die Zahl der Dateien, die noch in Ihrem Pod liegen, und spricht vom Löschen statt vom Zurücknehmen. Löschen können Sie die Dateien dort, wenn Sie Ihren Speicher bestätigt haben.

### Behoben
- Beim Import aus der alten Vivodepot-App (Beta-Version) konnten Angaben ohne Meldung fehlen, zum Beispiel eine zweite, abweichende Nummer oder ein eigener Text zu einer Ja/Nein-Frage. Bei einem neuen Import stehen solche Angaben im passenden Bereich oder im Feld „Weitere Angaben“. In bereits importierten Depots fehlen sie weiterhin; Sie finden sie in der alten Datei.
- Enthielt die Datei aus der alten Vivodepot-App Impfungen, brach der Import ab, nachdem ein Teil der Angaben schon gespeichert war. Das ist behoben. Bricht ein Import ab, bleibt das Depot jetzt, wie es war.
- Einstellungen, „Bedingung für Weitergaben“: Kennt die Anwendung eine gespeicherte Bedingung nicht, bleibt sie ausgewählt. Bisher stand dort „Keine“, und eine Änderung der Ausweichbedingung löschte sie.
- Dateien aus einer früheren Fassung öffneten sich erst nach langer Wartezeit, wenn sie ein zusätzliches, nicht verwendetes Sprachmodul enthielten. Das ist behoben.

## [v1.0.1111] – 2026-12-23

### Geändert
- Viele Texte in den Dialogen zum Exportieren und einige beim Importieren sind neu formuliert. Sie verwenden jetzt die Wörter auswählen, exportieren und importieren. Vor dem Export steht zum Beispiel „Wählen Sie aus, was exportiert wird.“
- Wenn Sie einen Bereich, einen Anlass oder eine eigene Auswahl exportieren, stehen nicht ausgewählte Angaben im Dialog unter „Nicht exportiert“ (bisher „Nicht mitgeschickt“). Angaben, die ein Format nicht abbilden kann, sind dort mit „in diesem Format nicht möglich“ gekennzeichnet. Am Ende des Dialogs steht, wie viele Angaben ausgewählt und nicht ausgewählt sind.
- „Selbst zusammenstellen“ hat neue Beschriftungen: Die beiden Listen heißen „Ausgewählt“ (bisher „Das geht mit“) und „Verfügbare Angaben“ (bisher „Angebot“). Die Knöpfe heißen „Hinzufügen“ und „Entfernen“ (bisher „Aufnehmen“ und „Wieder weg“). Der Knopf zum Speichern einer Zusammenstellung heißt „Speichern“ (bisher „Behalten“). Der Satz unter dem Suchfeld entfällt.
- Auch die Hilfe zum Exportieren, zum Weitergeben und zu besonders geschützten Angaben sagt jetzt, was exportiert wird und was nicht.

### Behoben
- Einträge einer Liste, deren Felder direkt im Bereich stehen, lassen sich wieder entfernen. Der Knopf „Entfernen“ war dort nicht sichtbar.

## [v1.0.1110] – 2026-12-22

### Geändert
- Beim Anlegen und Ändern eines Empfängerkreises steht jetzt der Hinweis, dass Empfängerkreise Ihren Namen als Kennzeichnung des Depots sehen.
- Lebenslage „Längere Krankheit“, Rechtsraum Deutschland: Der Hinweis zum Reha-Antrag beim Krankengeld nennt auch die Frist von vier Wochen, die die Krankenkasse ab dem 1. Januar 2027 setzen kann.

### Behoben
- Suche im Nachtmodus: Der eingegebene Text und die Treffer sind jetzt lesbar. Bisher standen sie in heller Schrift auf hellem Grund.

### Sicherheit
- VD-SEC-060 (niedrig): Behoben in v1110 (im Quellcode seit v1103).
  Fehler: Nach dem Schließen eines Dialogs oder dem Sperren konnten Eingaben, auch das Passwort, noch im Arbeitsspeicher liegen. Betroffen sind die Fassungen ab v1053 vor v1110.
  Behebung: Die Anwendung löst die Verweise auf diese Eingaben beim Schließen und beim Sperren.
  Abhilfe: Auf v1110 aktualisieren. In älteren Fassungen nach der Nutzung den Browser-Tab schließen.

## [v1.0.1108] – 2026-12-22

### Geändert
- Fenster und Blätter haben dieselbe, kleinere Eckenrundung. Auch die Kacheln für die Passwort-Wörter und den Wiederherstellungs-Code sind weniger stark gerundet.
- Die Statuspunkte heben sich in jeder Darstellung (hell, Nachtmodus, hoher Kontrast) mit einem Kontrast von mindestens 3:1 vom Hintergrund ab.
- In der Oberfläche steht Gold nur noch im Logo; Stellen, die bisher Gold trugen, erscheinen in Bernstein, die Symbole der Dokumente in Grau.
- In der Liste eines Bereichs stehen Titel und Stand am Handy in einer Zeile, ohne Vorschau der Angaben.
- Der Dialog zum Exportieren trägt den Titel „Exportieren“ und eine kürzere Beschreibung. In allen Fenstern steht das Kreuz zum Schließen rechts, außer bei hohem Kontrast.
- Knöpfe in Dialogen wachsen mit ihrer Beschriftung. Textknöpfe haben eine größere Trefferfläche, bei Bedienung mit der Maus auch der Aufklapper „Alle Angaben“ in einem Eintrag.
- Die Seiten zum Ablegen und Zurücknehmen einer Freigabe liegen jetzt im öffentlichen Quelltext. Ihre Texte, die Marke und die Angaben zur Betreiberin stehen in eigenen Dateien.

### Behoben
- Auf Englisch und mit dem französischen Sprachmodul steht der Eintrag zum Anlegen einer Person oder Institution in Auswahllisten in der richtigen Wortstellung.

## [v1.0.1105] – 2026-12-21

### Geändert
- In der hellen Ansicht hat der Schleier hinter einem Dialog überall dieselbe Farbe, auch beim Anlegen einer Datei.
- Der Stand einer Gruppe im Kopf der Gruppe erscheint jetzt in leiserer Farbe und normaler Schrift.

## [v1.0.1103] – 2026-12-21

### Behoben
- Anklickbare Zeilen eines Anlasses, die zu einem Feld führen, lassen sich mit der Tastatur öffnen (Tab, Eingabetaste) und tragen für Vorleseprogramme die Rolle eines Links.
- Eingabefelder für Name, Postleitzahl, Ort und Kontakt nennen ihren Zweck, sodass Browser und Hilfsmittel sie erkennen. Im Sub-Depot, unter Vollmacht und in Listeneinträgen bleibt das Ausfüllen durch den Browser aus.
- Vorschläge der Suche, das Personenfeld und das Chip-Feld lösen beim Loslassen aus statt beim Drücken; wer den Zeiger wegzieht, bricht die Auswahl ab.
- Lese-App: Das Feld zum Einfügen trägt eine sichtbare Beschriftung und eine Beschreibung.
- Die Knöpfe der Prüftermine sind im Nachtmodus lesbar.

### Sicherheit
- VD-SEC-060 (niedrig): Behoben in v1110 (im Quellcode seit v1103).
  Fehler: Nach dem Schließen eines Dialogs oder dem Sperren konnten Eingaben, auch das Passwort, noch im Arbeitsspeicher liegen. Betroffen sind die Fassungen ab v1053 vor v1110.
  Behebung: Die Anwendung löst die Verweise auf diese Eingaben beim Schließen und beim Sperren.
  Abhilfe: Auf v1110 aktualisieren. In älteren Fassungen nach der Nutzung den Browser-Tab schließen.

## [v1.0.1101] – 2026-12-20

### Neu
- Bestehende Listeneinträge lassen sich direkt in ihren Feldern ändern, ohne Bearbeiten-Knopf; unter einem eingelesenen Feld steht seine Herkunft.
- Eine Unterangabe an einem Chip kann auf ein Dokument aus „Meine Dokumente“ verweisen.
- Eine Datei für eine empfangende Person wird als JWE (RFC 7516) verschlüsselt; daneben gibt es dieselbe Auswahl als PDF, gekennzeichnet als „nicht verschlüsselt“.

### Geändert
- Zieht ein Feld in einen anderen Bereich um, sehen Kreise es an der neuen Stelle genau dann, wenn sie es an der alten Stelle sahen.

### Behoben
- Ein Kreis bekommt durch einen Feld-Umzug keinen ganzen Bereich mehr dazu. Nimmt die Person einen solchen Bereich aus dem Kreis, kommt er beim nächsten Öffnen nicht zurück.
- Ein offener Dialog nimmt den Hintergrund aus Tastaturbedienung und Vorleseprogramm.
- Ein entferntes Modul kommt beim nächsten Speichern und Start nicht zurück.
- Eine Frist-Regel aus einem Modul verhindert den Start der Anwendung nicht mehr.
- Nach dem Sperren bleiben keine Angaben und kein geöffnetes Dokument auf dem Bildschirm; das Vorlesen endet.

### Sicherheit
- VD-SEC-057 (hoch): Behoben in v1101.
  Fehler: War ein Dokument oder ein Blatt im Vollbild geöffnet, zum Beispiel eine Patientenverfügung, blieb es nach
  dem Sperren oder Schließen des Depots lesbar stehen. Ein laufendes Vorlesen konnte weiterlaufen, und Suche,
  Meldungen und Leisten konnten Angaben behalten. Betroffen sind die Fassungen vor v1101. Gefunden in einer internen
  Prüfung.
  Behebung: Beim Sperren und Schließen stellt die Anwendung die Seite auf den Stand vor dem Öffnen des Depots
  zurück, und das Vorlesen endet. Ein PDF, das in einem eigenen Browser-Tab geöffnet ist, bleibt dort offen.
  Abhilfe: auf v1101 aktualisieren. In älteren Fassungen das Depot speichern und den Browser-Tab schließen, bevor
  das Gerät unbeaufsichtigt bleibt.
- VD-SEC-058 (hoch): Behoben in v1101.
  Fehler: Seit v1077 ist der Bereich „Vermögen und Einkommen“ in andere Bereiche überführt. Standen danach am alten
  und am neuen Ort verschiedene Angaben, konnten geschützte Angaben vom alten Ort ohne Freigabe an einen
  Empfängerkreis gelangen, der diesen Bereich sehen durfte: in seiner Datei, seinem QR-Code oder über sein eigenes
  Passwort in der Depot-Datei. Das betraf Einkommen, Wohnkosten, monatliche Belastungen und
  Unterhaltsverpflichtungen. Betroffen sind die Fassungen v1077 bis v1100. Gefunden in einer internen Prüfung.
  Behebung: Eine Angabe, die am alten Ort stehen bleibt, ist so geschützt wie am neuen Ort.
  Abhilfe: auf v1101 aktualisieren und die Depot-Datei einmal speichern, wenn darin ein eigenes Passwort für eine
  andere Person eingerichtet ist. Bereits weitergegebene Dateien und QR-Codes ändert die Aktualisierung nicht.

## [v1.0.1100] – 2026-12-20

### Geändert
- Keine sichtbaren Änderungen in der Anwendung.

## [v1.0.1099] – 2026-12-20

### Geändert
- Angaben zur eigenen Person: Die Vorlagen nennen für Felder wie Vorname, Familienname oder E-Mail jetzt den Zweck, für das spätere automatische Ausfüllen. In der Oberfläche ändert sich damit noch nichts.

## [v1.0.1098] – 2026-12-20

### Geändert
- Meine Dokumente: Eine neu eingelesene ePI heißt „Produktinformation (ePI)“ statt „Packungsbeilage (ePI)“. Bereits abgelegte Dokumente behalten ihren Namen.

## [v1.0.1097] – 2026-12-20

### Geändert
- Gestaltung: Der aktive Eintrag in Seitenleiste und Abschnittsliste trägt keine Linie links mehr. Er hebt sich durch eine eigene Fläche und halbfette Schrift ab, meist zusätzlich durch einen feinen Ring.
- Gestaltung: Die Begrüßungsseite (Depot anlegen oder öffnen) ist flach gezeichnet; die Karte hat eine feine Linie, die Knöpfe haben keinen Schatten.
- Gestaltung: Die Symbolknöpfe der Kopfleiste am Handy (Suche, Darstellung, Menü-Marke) haben eine einheitliche Form. Die Liste eines Bereichs und die Abschnitte stehen ohne Rahmen, die Kacheln der Übersicht ohne Schatten.

### Neu
- Für Autorinnen und Autoren von Modulen: Schema und Bauanleitung für die Modulart „fragenliste“ (Vorschlagsfragen je Anlass). Die Anwendung nimmt Module dieser Art noch nicht auf.

## [v1.0.1096] – 2026-12-19

### Hinzugefügt
- SMART Health Link mit PDF: Hat ein Dokument in der Mappe eine PDF-Fassung, trägt ein Link beide zusammen, beide verschlüsselt und nur über das Manifest abrufbar. Die Abholseite bietet je Datei einen eigenen Knopf; fällt eine Datei aus, bleibt die andere abrufbar. Lässt sich das PDF nicht bauen, sagt der Dialog das.
- Feldregister: Die Seiten des Feldregisters gibt es auf Deutsch und auf Englisch, je Sprache ein eigener Seitenbaum. Ein Schalter in der Kopfleiste wechselt die Sprache.

### Geändert
- QR-Codes: Jeder QR-Code der Anwendung hat eine Ruhezone von vier Modulen, auf dem Bildschirm, im PDF, im Studio und in der Lese-App. Jedes QR-Bild trägt eine Beschreibung für Bildschirmleser.

### Behoben
- Hinweis zur Übernahme eines älteren Depots: Nach dem Neuladen erscheint der Hinweis nicht wieder.
- Vorprüfung eines Format-Moduls: Ein Feld mit eigenem Namensraum wurde als Fehler gemeldet und hielt die Ausgabe auf. Jetzt prüft die Vorprüfung seinen Text.

## [v1.0.1095] – 2026-12-18

### Hinzugefügt
- Elektronische Produktinformation (ePI): Eine Packungsbeilage nach dem EU-Standard ePI (ePI Implementation Guide 1.0.0 auf HL7 FHIR 5.0.0) oder nach dem internationalen HL7-Profil (emedicinal-product-info 1.0.0) wird als Packungsbeilage erkannt und unverändert abgelegt. Die Ansicht zeigt ihre Abschnitte. Ausgegeben wird genau die abgelegte Datei, als Datei, als PDF mit der Datei als Anhang oder als Link mit Abholseite. Die Beschriftung kommt je Sprache aus einem Textmodul.

## [v1.0.1094] – 2026-12-18

### Hinzugefügt
- Geöffnetes FHIR-Bündel: Die Ansicht eines geöffneten FHIR-Bündels zeigt bei einer Impfung Erkrankung, Dosis und Charge, wenn das Dokument sie trägt. Die Fassung bringt eine neue Schemastufe; ein Depot aus der vorigen Fassung behält seine Daten, ein älterer Kern öffnet ein Depot dieser Fassung nur lesend.
- Feste Werte eines Ausgabeformats: Ein Format-Modul kann Zeichensatz, Längengrenzen und feste Werte eines Ausgabeformats mitbringen. Die Ausgabe hält sie ein. Passt eine Angabe nicht, entsteht keine gekürzte Datei; Eintrag und Feld werden in der Vorprüfung genannt.
- Pläne aus dem Format-Modul: Ein Format-Modul kann einen Plan mit Seiten, Blatt und Code-Träger beschreiben. Der Kern gibt ihn als Datei und als PDF aus. Welche Angaben eines Eintrags mitgehen, legt die Beschreibung des Felds fest; sensible Angaben gehen nur mit Freigabe mit.
- Ausgabe-Vorlagen: Neue Filter schreiben Datumsangaben im Muster des Moduls und Kennungen in kompakter Form. Das Geschlecht der Person steht der Vorlage zur Verfügung, über dieselben Freigaben wie Name und Geburtsdatum; als sensible Angabe nur mit Freigabe.
- Griechisch und Kyrillisch im PDF: Ein neues Schrift-Modul bringt Schnitte für Latein, Griechisch und Kyrillisch (aus Inter 4.1, normal, fett und kursiv). Ist es eingebunden, gibt die PDF-Ausgabe Texte in diesen Schriften aus.
- Lese-App: Eine geöffnete Datei lässt sich wieder ausgeben, unverändert als Datei, als PDF mit der Datei als Anhang oder als Folge von QR-Codes. Weitere Wege kann ein Format-Modul bringen.

### Geändert
- Verwaltung: Die Ausgabe für die Verwaltung nennt je Feld den Bezug auf Kennung und Fassung des Bausteins im FIM-Baukasten. Dateien in der früheren eigenen Form lassen sich weiter einlesen.
- An eine Stelle senden: Gesendet wird nur an eine Stelle, die für genau dieses Dokument angeboten wird.
- Depots aus Fassung 1093: Module, die Fassung 1093 ab Werk mitbrachte, erkennen Kern und Lese-App weiter als ab Werk.

## [v1.0.1093] – 2026-12-18

### Hinzugefügt
- Anträge im Standardformat: Format-Module können den Inhalt eines Antrags in der Datei des Standards ausgeben. Dazu kommen ein Schritt „Angaben für diesen Antrag“ für Angaben, die nur zu diesem Antrag gehören, und Werte, die die Stelle selbst vorgibt. Anlagen gehen als Anhang oder als Bündel mit. Fehlt noch eine Angabe der Person oder ein Wert der Stelle, entsteht die Datei im Standard noch nicht; die Angaben gehen dann als PDF und als Link mit QR-Code hinaus, und ein Satz nennt, was fehlt.
- Bausteine für Format-Module: Felder können sich wiederholen, Mehrfachauswahl und Unterfelder von Listen gehen in die Ausgabe, Bedingungen („wenn“ und „wenn nicht“) steuern einzelne Zuordnungen, und Codelisten kommen aus dem Rechtsraum-Modul. Codelisten und die Zuordnung zu einem Standard stehen in den Modulen.
- Einlesen aus einem FHIR-Bündel: Ein Format-Modul kann die Ressourcen eines FHIR-Bündels einlesen. Je Ressource, die die Bedingungen des Moduls erfüllt, entsteht ein Eintrag in einem Listenfeld des Bereichs, etwa in der Medikamentenliste.
- Antwortdatei mit Schreibweise: Eine Antwortdatei trägt Sprache und Schreibregeln des Depots. Die Lese-App zeigt Datumsangaben in der Form der Datei. Ältere Antwortdateien bleiben gültig.
- Schriften im PDF: Ein Modul kann Ergänzungsschriften mitbringen, etwa für Georgisch oder Hebräisch. Für Zeichen, die die Schrift des Depots nicht enthält, setzt die PDF-Ausgabe sie ein, Lauf für Lauf innerhalb derselben Zeile. Fett bleibt fett, wenn die Ergänzungsschrift einen fetten Schnitt hat.
- An eine Stelle senden: In der Mappe, in der Patientenkurzakte und auf der Seite „Fertig“ nach dem Herausgeben gibt es den Knopf „An eine Stelle senden“, wenn eine Gegenstelle das Dokument annimmt. Er schickt dasselbe Bündel wie die Datei über die Austausch-Brücke an eine Gegenstelle. Die Brücke meldet sich dort mit SMART Backend Services an und legt das Dokument nach IHE MHD (ITI-105) ab; den Versand bestätigt die Person im Fenster der Brücke. Welche Dokumentarten eine Gegenstelle annimmt, steht in ihrem signierten Gegenstellen-Modul. Die Adresse der Brücke kommt aus dem Marken-Modul; ohne Adresse erscheint der Knopf nicht.
- Medikamente: Zu einem abgesetzten Medikament lässt sich der Grund des Absetzens eintragen. Ist das Enddatum vorbei und hat die Person keinen Stand gewählt, gilt ein Medikament im FHIR-Bündel als abgeschlossen. Das FHIR-Bündel nennt je Änderung, wann der Eintrag angelegt oder geändert wurde; das PDF nennt unter „Zuletzt geändert“ den Tag der letzten Änderung. Depots aus der vorigen Fassung behalten Stand und Herkunft.

### Geändert
- Anlass-Blatt: Die Felder stehen nach dem Designhandbuch im Raster aus zwei Spalten, die Beschriftung über dem Wert; auf dem Handy ist jedes Feld ganz breit. Den Schalter „auch im Druck“ unter geschützten Zeilen gibt es nicht mehr. Was in Druck, PDF und Datenfassung mitgeht, folgt derselben Regel wie bei der Herausgabe. Vor Druck und PDF nennt ein Satz am Bildschirm, was mitgeht.
- Drucken aus der Bildschirmansicht: Geschützte Zeilen, die nach dieser Regel nicht mitgehen, erscheinen auch dann nicht auf dem Papier, wenn das Blatt direkt aus dem Browser gedruckt wird. Es gilt derselbe Maßstab wie beim PDF.
- Kaufbeleg: Als klassische Signatur nimmt der Einlass nur ES256 an.
- Depots aus Fassung 1092: Module, die Fassung 1092 ab Werk mitbrachte, erkennen Kern und Lese-App weiter als ab Werk.

## [v1.0.1092] – 2026-12-17

### Hinzugefügt
- Erweiterungen entfernen: In den Einstellungen, Abschnitt Erweiterungen, hat jede Erweiterung, die nicht ab Werk im Depot liegt, einen Knopf zum Entfernen mit Rückfrage. Die Erweiterung geht mit ihren Bereichen, Texten und Regeln aus dem Depot. Ab Werk Eingebautes lässt sich so nicht entfernen.
- Angaben aus entfernten Erweiterungen: Was die Person in den Bereichen einer entfernten Erweiterung eingetragen hat, bleibt im Depot. Die Einstellungen führen diese Angaben in einem eigenen Abschnitt, je Bereich mit Feldnamen, Herausgeberin und Datum des Entfernens. Liest die Person die Erweiterung erneut ein, stehen die Angaben wieder im Bereich; bereits vorhandene Werte haben Vorrang.
- Angaben löschen: Die Angaben eines entfernten Bereichs löscht nur die Person selbst, über eine eigene Rückfrage. Beim Entfernen der Erweiterung bleiben alle Angaben erhalten.
- Kaufbeleg am Einlass: Trägt ein Erweiterungsbündel einen Kaufbeleg, prüft der Einlass ihn. Der Beleg ist doppelt signiert (ES256 und ML-DSA-65). Sein Zertifikat der Art Kaufbeleg hängt direkt unter dem Anker-Paar. Der Beleg muss zum Bündel passen, das die Signierstelle mit ihrem Prüfvermerk geprüft hat. Gilt ein vorhandener Beleg nicht, weist der Einlass das Bündel ab. Bei gültigem Beleg merkt sich die Erweiterung die Kaufkennung. Eine vom Bündel selbst mitgebrachte Kaufkennung wird verworfen.
- Kaufbeleg-Pflicht: Ein Bündel kann einen Kaufbeleg verlangen. Die Pflicht gilt nur, wenn sie in der signierten Nutzlast des Bündels steht. Ohne gültigen Beleg weist der Einlass ein solches Bündel ab. Ohne Pflicht und ohne Beleg ändert sich der Einlass nicht.
- Beleg beim Öffnen: Beim Öffnen des Depots wird der Beleg jeder Erweiterung neu gerechnet. Fehlt bei Pflicht ein gültiger Beleg, ist der Beleg ungültig oder stammt die Kaufkennung nicht aus dem nachgeprüften Beleg, wird die Erweiterung nicht gewählt; die Daten bleiben im Depot.
- Zeitbezug des Belegs: Das Zertifikat wird zum Ende seiner Laufzeit bewertet, und das Belegdatum muss in der Laufzeit liegen. Der Belegtag zählt in UTC, unabhängig von der Zeitzone des Geräts. Ein abgelaufenes Zertifikat gilt nicht als widerrufen.
- Widerruf eines Kaufbeleg-Schlüssels: Er trifft alle Belege dieses Schlüssels, unabhängig vom Belegdatum. Beim Öffnen meldet die Anwendung, dass der Kaufbeleg erneuert werden muss; die Einstellungen zeigen die Meldung an der nicht gewählten Zeile der Erweiterung. Ein erneut eingelesenes Bündel mit frisch geprüftem Beleg ersetzt die Erweiterung am selben Platz.
- Dokumenttypen aus Modulen: Ein weiterer Dokumenttyp kommt als Prüfmodul der Art `dokumenttyp@1`. Der Kern liest die eingebauten Typen und danach die der Module. Eingebaute Typen und Pakete bleiben reserviert. Eine ungültige Zeile im Modul verwirft nur sich selbst. Der Bereich kommt aus dem Modul, sonst gilt der Bereich Gesundheit. Die Beschriftung kommt aus dem Textsatz, ohne Text steht die Kurzform des Moduls.

### Geändert
- Seite „Was möchten Sie erledigen?“: Die Anlass-Kacheln haben eine Haarlinie, Rundung 8 und einen Schatten nur beim Darüberfahren. Die Hinweise haben Hinweisfläche, Linie in Salbei, Rundung 8 und einen gewöhnlichen Nebenknopf. Die Form folgt dem freigegebenen Entwurf der Seite.
- „Keine Sicherungskopie“: Der Hinweis steht in Rot: Ohne Sicherungskopie droht Datenverlust, und Hinweise werden nach Wichtigkeit eingefärbt.
- Kaufbeleg-Zertifikat: Es gilt nie als Herausgeberin eines Bündels. Kern und Lese-App weisen ein Bündel ab, das unter einem solchen Zertifikat steht.
- Ausschnitte für Empfängerkreise: Kaufkennung und Kaufbeleg einer Erweiterung gehen in keinen Ausschnitt an Dritte.

## [v1.0.1091] – 2026-12-17

### Hinzugefügt
- Einlesen von FHIR und IPS: Der Status einer eingelesenen Angabe bleibt erhalten. Weicht er von der Vorgabe ab, nennen ihn der Text des Eintrags und das PDF. Unter der Zeile der Medikationsliste stehen die Unterangaben mit ihrer Beschriftung, zum Beispiel der Stand eines eingelesenen Medikaments, und jede Dosierung, nicht nur die erste.
- Ausgeschlossene Ressourcen beim Einlesen: Eine Ressource, die nicht übernommen wird, erscheint mit Namen und Grund in der Liste der nicht übernommenen Angaben, und der Satz nach dem Übernehmen nennt sie. Gründe sind unter anderem die FHIR-Codes `entered-in-error` und `not-done` sowie ein Statuscode, den die Zuordnung nicht kennt.
- Signierstelle: Ein Kaufbeleg-Schlüssel (`kaufbeleg-…`) neben dem Schlüssel für Prüfvermerke; jede Art zeichnet nur ihre eigene Nutzlast. Kaufbelege tragen eine doppelte Signatur (ES256 und ML-DSA-65). Ein Werkzeug der Signierstelle füllt den Vorrat an Kaufbelegen. Es begrenzt die Zahl je 24 Stunden insgesamt und je Bündel und hält einen Deckel für den Vorrat je Bündel. Nachgefüllt wird erst, wenn das Gateway den vorigen Vorrat quittiert hat.
- Zertifikat der Signierstelle und des Kaufbeleg-Schlüssels: Ein Werkzeug stellt es unter dem Anker-Paar v3 aus (Ed25519 und ML-DSA-65, Laufzeit höchstens bis 31.12.2035). Eine Einzelsignatur genügt nicht.
- Anker-Paar v3: Ein Befehl erzeugt das Paar und teilt es in Papier-Anteile (k von n). Auf die Platte kommen nur das Protokoll und die öffentlichen Einträge.

### Geändert
- GitHub-Startseite: `README.md` (englisch) und `README_de.md` (deutsch) nennen den Inhalt des Repositorys in einer Tabelle (Kern, weitere Anwendungen, Module, Werkzeuge, Tests, Dokumentation) und enthalten die Abschnitte „Prüfung“ und „Mitwirkung“. `QUICKSTART.md` (englisch) und `QUICKSTART_de.md` (deutsch) nennen den Verlust von Passwort und Wiederherstellungs-Code, die Depot-Datei als dauerhafte Kopie und den Home-Bildschirm auf iPhone und iPad.
- Grundsatz: README, FAQ, SOVEREIGNTY, `publiccode.yml`, `funding.json`, DESIGN und `PRINCIPLES.md` beschreiben die verschlüsselte Depot-Datei in der Hand der Person statt „kein Konto“.
- U2-ADR-486: Der Nachtrag vom 02.12.2026 steht im Repository (Anker-Paar v3 mit Pflicht zur doppelten Signatur, Algorithmus Ed25519 nach RFC 9864, hybrider KEM erst mit Bezeichner).
- Release-Notes v1087: Der Prüfvermerk der Signierstelle gilt, sobald ein Ankerpaar hinterlegt ist. Der Ablauf der Zertifikate einer Erweiterung und der Widerruf des Zertifikats der Herausgeberin sind getrennt beschrieben; nur beim Widerruf braucht die Erweiterung den Prüfvermerk.

### Behoben
- Selbstbewertung nach BSI TR-03161 Teil 2: Die Einleitung nennt Fundstelle und Probe jetzt „wo vorhanden“. Bisher stand dort, jede Anforderung habe beides.
- Einlesen und Ausgeben von FHIR: Ein unbekannter Statuscode wird nicht mehr durch die Vorgabe ersetzt; die Ressource wird nicht übernommen und mit Grund genannt. Bisher ging der eingelesene Status verloren, und ein ausgegebenes MedicationStatement trug immer den Status `active`.

## [v1.0.1090] – 2026-12-16

### Hinzugefügt
- Selbstbewertung nach BSI TR-03161 Teil 2 (Web-Anwendungen, Version 2.0 vom 25.03.2024): Unter `docs/security/` liegt eine Zuordnung der Anwendung, der Lese-App und der Auslieferung zu den Anforderungen der Technischen Richtlinie, je Anforderung mit Stand und Umsetzung, wo vorhanden mit Fundstelle im Repository und Probe, als Markdown, JSON und PDF. Es handelt sich um eine Selbstbewertung; eine Prüfung durch eine externe Prüfstelle steht aus.
- Bedrohungsmodell: `docs/security/bedrohungsmodell.md` ordnet die Bedrohungen nach STRIDE und nennt je Bedrohung die Gegenmaßnahme und die Probe, die sie hält.

### Geändert
- Herkunftsangabe von Erweiterungen: Ist eine Erweiterung digital unterschrieben, ihr Herausgeber aber nicht anerkannt, steht in der Anwendung und in der Hilfe jetzt „digital unterschrieben, Herausgeber nicht anerkannt“. Bisher hieß es an beiden Stellen „digital unterschrieben, Stelle nicht anerkannt“.
- Hilfe: Mehrere Abschnitte sind neu gefasst, unter anderem „Weitergeben“, „Eintragen und Dokumente“, „Erweiterungen und woher sie kommen“ und „Lese-App“. „Importieren“ ersetzt dort „einlassen“.

### Behoben
- Sicherheitsbeschreibung zur Passwortlänge: `SECURITY.md` nennt jetzt die Mindestlänge von 12 Zeichen für ein eigenes Passwort, die die Anwendung prüft. Bisher stand dort eine Mindestlänge von 8 Zeichen.
- Hilfe zur Herkunft von Erweiterungen: Der Hilfe-Abschnitt nennt jetzt auch den Vermerk „nicht verwendet“, den die Anwendung an Erweiterungen ohne Wirkung zeigt. Bisher zeigte die Anwendung den Vermerk, die Hilfe in der Anwendung erwähnte ihn nicht.

## [v1.0.1089] – 2026-12-16

### Geändert
- Ereignisse an Feldern, die eine Person nennen: Ein Template kann bei einem solchen Feld angeben, auf welche Ereignisse es reagiert, etwa eine Änderung des Familienstands oder einen Todesfall. Tritt ein solches Ereignis bei der genannten Person ein, markiert die Anwendung den Eintrag, der sie nennt, zur Durchsicht. Bisher blieb diese Angabe im Template ohne Wirkung; es reagierten nur Felder, die im Verzeichnis der Ereignisse eingetragen oder als Modul angedockt sind.

### Behoben
- Export ohne Datei wegen einer Kennung: Entsteht bei einem Export keine Datei, weil ein Format eine Kennung samt Freigabe verlangt und diese fehlt, nennt die Meldung jetzt die Kennung. Sie sagt auch, ob die Kennung eingetragen, aber nicht freigegeben ist, oder ob sie fehlt oder ungültig ist. Bisher meldete die Anwendung, es sei nichts eingetragen, obwohl Angaben vorhanden waren.

## [v1.0.1088] – 2026-12-16

### Hinzugefügt
- Export eines ganzen Bereichs: Ein Format-Modul kann einen Bereich als Ganzes exportieren, sobald es das vorsieht. Die Anwendung füllt die Vorlage des Moduls mit den Angaben des Bereichs und mit seinen Listen. Für sichtbare und sensible Angaben gelten dieselben Regeln wie bei den übrigen Exporten. Ein Format-Modul, das sich auf einen Standard beruft und nicht ab Werk mitkommt, wird nur mit geprüfter Signatur angenommen.
- Kennungen nur mit Freigabe: Beim Export eines ganzen Bereichs gehen Kennungen wie eine Versichertennummer nur dann in die Datei, wenn sie für genau diesen Export freigegeben sind. Die Freigabe gilt einmal und wird nicht gespeichert. Verlangt ein Format eine Kennung, die nicht freigegeben ist, entsteht keine Datei.
- Prüfsatz je Fassung: Zu jedem vorgebauten Produkt gibt es einen signierten Prüfsatz. Damit lässt sich prüfen, ob eine Produktdatei genau der ausgelieferten Fassung entspricht. Das Prüfwerkzeug `tools/pruefsatz-pruefen.js` liegt im öffentlichen Repository.
- Einheiten nach UCUM: Die Einheitentabelle von UCUM (Fassung 2.3) kommt als Prüfmodul mit. Nennt ein Format-Modul Einheiten nach UCUM, prüft die Anwendung sie beim Einlesen des Moduls. Ein Modul mit einer unbekannten Einheit wird abgewiesen. Ohne das Prüfmodul lautet das Ergebnis „nicht geprüft“, nie „gültig“.

### Geändert
- Sprache vor dem Depot: Ist vor dem Anlegen eines Depots eine Sprache gewählt, für die das Produkt kein vollständiges Sprachmodul hat, sagt die Anwendung das in dieser Sprache. Ein Knopf führt zur Adresse der Marke, unter der es das Produkt gibt.

### Behoben
- Export ohne Inhalt: Gibt ein Export nichts her, entsteht keine Datei mehr. Bisher entstand eine Datei mit dem Inhalt „null“, und die Anwendung meldete den Export als fertig. Jetzt nennt sie den Grund: Entweder fehlt eine Freigabe für sensible Angaben, oder es ist nichts eingetragen, was das Format aufnimmt.

## [v1.0.1087] – 2026-12-15

### Hinzugefügt
- Fassung prüfen: Nennt das Branding-Modul eine Fassungsquelle, kann die gehostete Anwendung auf Knopfdruck prüfen, ob eine neuere Fassung vorliegt. Die Adresse liest sie aus der eigenen Startseite; die Fassungsdatei ist signiert. Lässt sich die Datei nicht prüfen, meldet die Anwendung „Prüfung der Fassung nicht möglich.“, nie die neueste Fassung.
- Gesundheitsdaten abholen: Eine eigene Abholseite holt die eigenen Gesundheitsdaten bei einer Gegenstelle ab, die die EU Health Data API (Fassung 1.0.0-ballot) anbietet. Die Anmeldung läuft nach SMART App Launch 2.2.0, die Daten kommen als FHIR-Bundle und lassen sich über den IPS-Import ins Depot übernehmen. Anwendung und Lese-App bauen dafür selbst keine Verbindung auf.
- Weitergaben: Eine Freigabe, ein Widerspruch oder ein Widerruf gegenüber einer Stelle lässt sich mit Einrichtung, Datum und Rechtsgrundlage festhalten. Die Ausgabe gibt es als HL7 FHIR R4 Consent, als PDF und als QR-Code.
- Export als SD-JWT VC: Über ein Format-Modul lassen sich Daten als SD-JWT VC exportieren.

### Geändert
- Wortwahl: In Oberfläche, Hilfe und Studio heißt es jetzt „importieren“ und „exportieren“ statt „einlesen“ und „herausgeben“.
- Impfungen: Impfungen stehen als Liste mit Impfung, Datum und Dosis. Ein bisheriger Freitext wird beim Öffnen zur ersten Zeile der Liste; seine Herkunft bleibt erhalten. Der IPS-Import übernimmt mehr Arten von Einträgen. Was sich nicht zuordnen lässt, bleibt am Original oder fällt mit Angabe des Grundes weg.
- Messwerte: Die FHIR-Ausgabe der Messwerte setzt ein Format-Modul zusammen; Aufbau, Feldnamen und Profile kommen aus dem Modul, seine Beschriftung aus dem Sprachmodul.
- Sicher weitergeben: Über dem Knopf steht, wer die Ablage betreibt; der Knopf nennt ihre Adresse. Bei den Weitergaben heißt der Knopf zum Zurücknehmen jetzt „Widerruf an Empfänger“.
- Fristen: Fristen und Vorschläge zur Gültigkeit eines Dokuments kommen aus dem Rechtsraum-Modul. Zahlen können ein Apostroph als Tausendertrenner tragen.
- Anführungszeichen: Ein Sprachmodul kann festlegen, welche Anführungszeichen gelten.
- Prüfvermerk der Signierstelle: Der Vermerk trägt zwei Signaturen, ES256 und ML-DSA-65. Das Zertifikat der Signierstelle gilt nur unter dem Ankerpaar. Vivodepot und die Lese-App erkennen einen Prüfvermerk an, sobald ein Ankerpaar hinterlegt ist.

### Behoben
- Erweiterungen: Eine geprüft eingelassene Erweiterung wirkt weiter, wenn ihre Zertifikate später ablaufen. Wird das Zertifikat der Herausgeberin widerrufen, wirkt sie weiter, wenn der Prüfvermerk der Signierstelle gilt; das ist möglich, sobald ein Ankerpaar hinterlegt ist. Signaturen und Inhalt werden beim Öffnen weiter geprüft.
- QR-Code: Text mit Zeichen außerhalb von ASCII geht als UTF-8 mit ECI-Kennung in den QR-Code. So kommen auch griechische oder kyrillische Buchstaben bei Lesegeräten, die UTF-8 auswerten, unverändert an.
- Ohne Netz: Ohne Netzverbindung liefert die Anwendung die gespeicherte Kopie nur für die eigene Startseite aus, nicht für die Lese-App oder andere Seiten.
- Seitenkopf: Die HTML-Prüfung meldet im Kopf von Anwendung und Lese-App keine Fehler mehr; die Konsolenmeldung zu frame-ancestors beim Laden entfällt.

## [v1.0.1086] – 2026-12-14

### Sicherheit
- VD-SEC-033 (hoch): Behoben in v1086.
  Fehler: Die gehostete Anwendung wird still aktualisiert. Ob die laufende Fassung der veröffentlichten entspricht, ließ
  sich nicht nachsehen. Gefunden in einer internen Prüfung (simuliertes Kryptogutachten v1070).
  Behebung: Der Abschnitt „Über“ in den Einstellungen zeigt jetzt den Fingerabdruck (SHA-256) der laufenden Anwendung,
  so wie der Browser sie für den Betrieb ohne Netz gespeichert hat. Er lässt sich mit dem Fingerabdruck der Fassung in
  SECURITY.md vergleichen und macht eine unbeabsichtigte Abweichung sichtbar. Ein Echtheitsnachweis ist er nicht: Eine
  absichtlich veränderte Anwendung kann jeden Wert anzeigen. Läuft die Anwendung ohne gespeicherte Kopie, steht dort
  „Nur in der gehosteten Anwendung“.
  Abhilfe: auf v1086 aktualisieren. Wer prüfen will, vergleicht den Fingerabdruck mit SECURITY.md.
- VD-SEC-034 (hoch): Behoben in v1086.
  Fehler: Eine Depot-Datei ließ sich aus Teilen zweier Fassungen zusammensetzen: Verschlüsselte Einheiten und Umschläge
  einer älteren Fassung gingen unter dem Geheimteil einer neueren auf. So konnte ein widerrufenes Fach wieder aufleben.
  Gefunden in einer internen Prüfung (simuliertes Kryptogutachten v1070).
  Behebung: Jeder Geheimteil trägt jetzt einen Hash über die Einheiten und Umschläge seines Eintrags. Anwendung und
  Lese-App öffnen einen Eintrag nicht, dessen Einheiten oder Umschläge aus einer anderen Fassung stammen. Eine
  vollständige ältere Kopie der Datei bleibt in sich gültig. Dateien, die vor dieser Fassung gespeichert wurden, tragen
  die Prüfung erst nach dem nächsten Speichern.
  Abhilfe: auf v1086 aktualisieren und die Depot-Datei einmal speichern. Ältere Kopien der Datei, die Sie selbst
  aufbewahren und in denen ein inzwischen widerrufenes Fach noch besteht, durch die neue ersetzen. Eine Kopie, die eine
  andere Person schon hat, bleibt in sich gültig.
- VD-SEC-037 (mittel): Behoben in v1086.
  Fehler: Für ein Fach, eine Empfänger-Datei und einen QR-Code galt beim Setzen nur eine Mindestlänge von 12 Zeichen;
  ein leicht zu ratendes Passwort war erlaubt. Gefunden in einer internen Prüfung (simuliertes Kryptogutachten v1070).
  Behebung: Beim Setzen eines solchen Passworts gilt jetzt nur ein starkes Passwort: der Wortvorschlag oder mindestens
  16 Zeichen mit drei Zeichenarten. Ein schwaches Passwort wird beim Setzen abgelehnt, mit dem Verweis auf „Passwort
  vorschlagen“. Bestehende Fächer und Weitergaben öffnen wie bisher; das eigene Passwort braucht weiter mindestens 12
  Zeichen.
  Abhilfe: auf v1086 aktualisieren. Wer ein Fach mit einem Passwort eingerichtet hat, das die neue Regel nicht erfüllt,
  entfernt es mit „Passwort dieser Person entfernen“ und richtet es mit einem starken Passwort neu ein. Für eine
  Empfänger-Datei oder einen QR-Code mit einem solchen Passwort eine neue Datei oder einen neuen Code erzeugen. Eine
  Datei, die schon weitergegeben ist, öffnet mit ihrem bisherigen Passwort weiter.
- VD-SEC-039 (mittel): Behoben in v1086.
  Fehler: Ein Fach mit Ablaufdatum war nach dem Datum nur in der Anwendung gesperrt; mit der Datei, dem Fachpasswort und
  einer verstellten Uhr blieb der Inhalt lesbar. Gefunden in einer internen Prüfung (simuliertes Kryptogutachten v1070).
  Behebung: Nach Ablauf der Frist schreibt Vivodepot beim Speichern keinen Inhalt mehr in das Fach. Wird die Frist
  verlängert, ist der Inhalt nach dem nächsten Speichern wieder da. Eine Kopie der Datei, die vor dem Fristende
  gespeichert wurde, bleibt, wie sie ist.
  Abhilfe: auf v1086 aktualisieren; bei einem schon abgelaufenen Fach die Depot-Datei einmal speichern.
- VD-SEC-041 (niedrig): Behoben in v1073, Hinweis nachgetragen mit v1086.
  Fehler: Beim Import eines SD-JWT waren die Offenlegungen nicht an die Signatur gebunden. Gefunden in einer internen
  Prüfung (simuliertes Kryptogutachten v1070).
  Behebung: Seit v1073 gleicht die Anwendung jede Offenlegung mit ihrem Digest in `_sd` ab (RFC 9901, Abschnitt 7.1).
  Eine selbst signierte oder unsignierte Form gilt nach dem Import im Stempel als eingetragen, und das PDF der Antwort zeigt „selbst eingetragen“, nie „aus einem Nachweis“; das hält seit v1086 eine Probe fest.
  Abhilfe: auf v1073 oder neuer aktualisieren; ab v1073 ist nichts zu tun.
- VD-SEC-043 (niedrig): Behoben in v1086.
  Fehler: Ein Zertifikat mit unlesbarem Ablaufdatum galt als unbefristet gültig. Gefunden in einer internen Prüfung
  (simuliertes Kryptogutachten v1070).
  Behebung: Anwendung, Lese-App und Studio werten ein unlesbares Ende als abgelaufen und einen unlesbaren Beginn als
  noch nicht gültig.
  Abhilfe: auf v1086 aktualisieren.
- VD-SEC-045 (niedrig): Behoben in v1086.
  Fehler: Eine wartende neue Fassung der Anwendung ließ sich von jeder Seite desselben Ursprungs (Origin) aktivieren.
  Gefunden in einer internen Prüfung (simuliertes Kryptogutachten v1070).
  Behebung: Sie wird nur noch aus einem Fenster der Anwendung selbst aktiviert.
  Abhilfe: auf v1086 aktualisieren.
- VD-SEC-048 (hoch): Behoben in v1086.
  Fehler: Die Hülle des Wiederherstellungs-Codes in der Depot-Datei war an nichts gebunden. Eine fremde Hülle konnte
  unbemerkt bleiben, bis man den Code im Notfall brauchte. Gefunden in einer internen Prüfung (simuliertes
  Kryptogutachten v1070).
  Behebung: Die Hülle ist jetzt an die Datei gebunden. Wurde sie in einer Datei eingesetzt, getauscht oder entfernt,
  übernimmt Vivodepot sie beim Öffnen nicht und meldet, dass sich unverschlüsselte Angaben verändert haben, mit dem
  Namen „wiederherstellung“; der Code gilt dann als nicht eingerichtet. Dateien, die vor dieser Fassung gespeichert
  wurden, tragen die Prüfung erst nach dem nächsten Speichern.
  Abhilfe: auf v1086 aktualisieren und die Depot-Datei einmal speichern. Wer unsicher ist, ob der Code noch passt,
  richtet ihn vor dem Speichern neu ein. Meldet die Anwendung eine veränderte Angabe „wiederherstellung“, den
  Wiederherstellungs-Code neu einrichten.
- VD-SEC-049 (niedrig): Behoben in v1086.
  Fehler: Die Antwort an eine Einrichtung wurde zur Wahl der Füll-Länge bis zu 14-mal unter demselben Schlüssel und
  demselben IV verschlüsselt; nur ein Ergebnis verließ die Funktion. Der Schlüssel ist je Antwort neu, ausnutzbar war
  das nicht. Gefunden in einer internen Prüfung (simuliertes Kryptogutachten v1070).
  Behebung: Die Füll-Länge wird vorher berechnet, verschlüsselt wird genau einmal. Das Format der Antwort bleibt gleich.
  Abhilfe: auf v1086 aktualisieren.
- VD-SEC-054 (niedrig): Behoben in v1086.
  Fehler: Beim Export über ein Format-Modul konnten Zeichenfolgen wie „$&“ im Hinweis des Moduls Teile der Datei in den
  Kommentar am Anfang der XML-Datei kopieren. Gefunden in einer internen Prüfung (simuliertes Kryptogutachten v1070).
  Behebung: Der Hinweis wird jetzt wörtlich eingesetzt.
  Abhilfe: auf v1086 aktualisieren.
- VD-SEC-055 (hoch): Behoben in v1086.
  Fehler: Scheiterte beim Öffnen einer Depot-Datei die Umstellung auf das aktuelle Format, blieben die Module der Datei
  wirksam, ohne dass sie geprüft waren. Gefunden in einer internen Prüfung (simuliertes Kryptogutachten v1070).
  Behebung: Jetzt gelten sie dann als nicht gewählt, wie beim Öffnen eines Sub-Depots; Module ab Werk und Module, deren
  Prüfung beim Öffnen gelungen ist, bleiben wirksam.
  Abhilfe: auf v1086 aktualisieren.

### Behoben
- Zugänge für Personen: Ein Zugang für eine Person, der bis zu einem bestimmten Tag gilt, endet jetzt auch dann, wenn das Datum in der Datei nicht in der vorgesehenen Form steht. Bisher konnte ein solcher Zugang ohne Ende gelten, etwa bei einem Datum wie 31.12.2099. Ein Zugang ohne Datum bleibt unbefristet, und der letzte Tag gilt weiter mit.

## [v1.0.1085] – 2026-12-12

### Hinzugefügt
- Einlesen: Ein Format-Modul kann festlegen, dass ein eingelesener Nachweis als Original im Depot abgelegt wird. Die Datei liegt danach unverändert in einer Mappe; Felder werden aus ihr nicht befüllt. Diesen Weg nimmt die Anwendung nur für Module ab Werk oder Module mit geprüftem Beleg.

### Geändert
- Barrierefreiheit: Der Name, den Bildschirmleser und Sprachsteuerung für die Knöpfe Einlesen, Herausgeben und A+ verwenden, enthält ihren sichtbaren Text. Die Seitenleiste kennzeichnet den geöffneten Eintrag auch für Bildschirmleser. Der Knopf für das Foto auf dem Deckblatt zeigt seine Beschriftung bei schmaler Ansicht und größerem Textabstand vollständig.

## [v1.0.1084] – 2026-12-12

### Hinzugefügt
- Gesundheit: Messwerte aus einem Gerät oder einer App lassen sich einlesen. Ein Export als ZIP mit XML oder CSV wird Stück für Stück gelesen; die Werte stehen danach als Messreihe im Depot. Was für ein Gerät oder eine App gilt, steht in einem Format-Modul. Ausgegeben werden die Messwerte als FHIR R4 Observation, als PDF und als Link mit QR-Code. Jeder Messwert nennt seine Herkunft: das Gerät als Device mit einer Provenance, Werte ohne Gerät mit der Person als Autorin. Die Herkunft wird angezeigt und nicht als Vertrauen gewertet.
- Gesundheit: Der FHIR-Prüfer prüft jetzt auch Bindungen der Stärke required und extensible gegen die mitgelieferten Wertemengen. Ein Wert außerhalb einer required-Wertemenge ist ein Fehler, außerhalb einer extensible-Wertemenge ein Hinweis. Mitgeliefert sind nur Wertemengen aus Systemen mit CC0-Lizenz (HL7); Stellen ohne mitgelieferte Wertemenge stehen unter „Nicht geprüft“.
- Depot: Jedes neu angelegte Depot trägt eine Liste seiner Bausteine (Gerüst und je Baustein Art, Pfad und Prüfsumme). Die Liste kommt aus dem Rezept des Produkts und beschreibt die Datei; sie ist kein Echtheitsurteil. Der Vollexport führt sie mit, ein Import übernimmt sie nie aus fremden Daten.
- Mitwirken: Ein Werkzeug schreibt eine Fassung des Feldregisters in einen Klon des öffentlichen Verzeichnisses, unter CC0-1.0, mit README, LICENSE und einem CHANGELOG.md, das Änderungen je Kennung und je Zuordnung nennt. Es bricht ohne Schreiben ab, wenn eine Prüfsumme nicht stimmt, die Fassung nicht jünger ist oder eine Kennung der vorigen Fassung fehlt.

### Geändert
- Studio: Die Prüfung von Format-Modulen im Studio ist jetzt dieselbe wie in der Anwendung; sie wird aus der Anwendung erzeugt statt von Hand nachgeführt. Das Studio prüft damit auch Ausgabe-Module und Module mit Strom-Lesern wie die Anwendung.
- Mitwirken: Der Bau des Feldregisters bricht ab, wenn eine Zuordnung eine Person ohne Tag ihrer Zustimmung nennt.
- Mitwirken: Die Prüfung vor der Aufnahme einer Änderung fährt zuerst die Tests der Änderung und die am häufigsten roten Tests und endet beim ersten Fehler.

## [v1.0.1083] – 2026-12-11

### Hinzugefügt
- Mitwirken: Das Gestaltungsdokument DESIGN.md (englisch, deutsch in docs/DESIGN_de.md) und die Datei docs/design-tokens.tokens.json im Format der W3C Design Tokens Community Group (Design Tokens Format Module 2025.10) entstehen jetzt aus der Gestaltungsdefinition der Anwendung. Das Dokument nennt Grundwerte, Stufen und Vorlagen, beide Dateien die Farbwerte für hell, hohen Kontrast und Nacht. Eine weitere Sprachfassung des Dokuments entsteht durch einen neuen Textrumpf und einen Eintrag in tools/erscheinung/design-md/design-md.json, ohne Eingriff in das Werkzeug.

### Geändert
- Mitwirken: CONTRIBUTING.md und GOVERNANCE.md sagen jetzt, wo die Autorenzeile einer Person steht. Übersetzungen, Bearbeitungen von Vorlagen und Zuordnungen nimmt Vivodepot als eigenen Commit auf; die Autorenzeile zeigt dort GitHub am Pull Request. Andere Pull Requests, die übernommen werden, tragen sie weiter im Verlauf.
- Mitwirken: Das Issue-Formular „Map this field“ fragt jetzt wie das Formular für Übersetzungen, ob die Person mit Name und, falls angegeben, ORCID-Kennung genannt werden möchte.
- Mitwirken: Die Prüfläufe vor der Aufnahme einer Änderung sind kürzer. Je Änderung laufen die Tests, die sie direkt berührt; die übrigen fährt der volle Lauf vor einer Fassung, aufgeteilt auf mehrere Rechner. Tests, deren Dateiname Selbst-Einlass, Passwort, Krypto, Störfall, Wiederherstellungs-Code oder Sperre nennt, laufen auf dem lokalen Rechner, auch wenn ihr Inhalt das nicht verrät. Ein Prüflauf bricht unter hoher Last nicht mehr ab, wenn sein Arbeitsverzeichnis beim Aufräumen noch beschrieben wird. Die Anwendung ändert sich dadurch nicht.

## [v1.0.1082] – 2026-12-09

### Hinzugefügt
- Studio: In der Kachel für Sprachmodule übersetzt man Vivodepot im Abschnitt „Neue Sprache übersetzen“ jetzt selbst in eine neue Sprache, Zeile für Zeile. Ausgangspunkt ist das veröffentlichte englische oder deutsche Sprachmodul. Das Studio zeigt den Fortschritt, sucht in den Zeilen, zeigt auf Wunsch nur die offenen und weist auf Platzhalter hin, die gegenüber dem Ausgangstext fehlen oder hinzukommen. Ein Zwischenstand lässt sich speichern und wieder laden, auch als XLIFF 2.1 für Übersetzungsprogramme. Ausgegeben wird das Sprachmodul als JSON, als XLIFF und als PDF-Prüfbericht; in derselben Kachel lässt es sich signiert ausgeben.
- Studio: Eine solche Übersetzung lässt sich mit „Als Beitrag einreichen“ an Vivodepot geben. Wer einreicht, stellt die übersetzten Oberflächen- und Hilfetexte mit einem Haken unter die EUPL-1.2. Für übersetzte Texte aus Vorlagen, Bereichen und Modulen räumt die Person mit einem zweiten Haken der Vivodepot GmbH ein einfaches Nutzungsrecht ein; das Studio zeigt die Haken, die zu den übersetzten Texten gehören. Mit einem eigenen, freiwilligen Haken entscheidet die Person, ob sie mit Name und, falls angegeben, ORCID-Kennung genannt wird. Eine ORCID-Kennung wird auf ihre Prüfziffer geprüft. Das Studio speichert die Beitragsdatei, dazu XLIFF und PDF. Man schickt sie per E-Mail an register@vivodepot.de; die E-Mail bereitet das Studio vor.
- Mitwirken: Ein Werkzeug nimmt eingereichte Beiträge auf, als Beitragsdatei aus dem Studio oder als Modul aus einem Pull Request. Es prüft die Haken je Textart und schreibt das Modul an sein Ziel. Der Pull Request selbst wird nicht übernommen; der Commit entsteht neu, im Namen von Vivodepot. Wer der Nennung zugestimmt hat, steht mit Name und, falls angegeben, ORCID-Kennung nur in bereiche/mitwirkende.json. Ein Widerruf nimmt den Namen dort wieder heraus.
- Mitwirken: Auf openCoDE wird jetzt auch die eigene Stückliste der Software (vivodepot.sbom.cdx.json, CycloneDX) zu DevGuard hochgeladen. Der Scan des Quelltexts findet dort nur Lockfiles, und die nennen nur Entwicklungsabhängigkeiten. Die Bibliotheken, die in die Anwendung eingebettet sind, nennt allein diese Stückliste; bisher las kein Prüflauf sie.

### Geändert
- Studio: Der Text der Kachel für das Erscheinungsbild sagt jetzt, dass ein Erscheinungsbild wie jedes Modul eine Signatur braucht. Vorher hieß es dort, bei den übrigen Modul-Arten reiche ein Modul ohne Signatur; das galt schon nicht mehr.
- Studio: In der Kachel „Daten bereitstellen“ unter „Weitere Wege“ steht der Hinweis „in Arbeit“ jetzt unter dem Titel, und der Text ist so breit wie in den anderen Kacheln. Vorher blieb dem Text daneben oft nur eine Spalte von ein, zwei Wörtern.

### Behoben
- Depot: Beim Anlegen hält Vivodepot im Depot fest, mit welchen Bereichen, Vorlagen und Modulen es ausgeliefert wurde; beim Öffnen einer älteren Datei werden diese Angaben ergänzt. Solange das Depot danach geöffnet war, konnten sie sich ohne Zutun der Person ändern, wenn Vivodepot die Texte einer Sprache anwendete, und standen beim nächsten Speichern so in der Datei. Jetzt bleiben sie so, wie sie beim Anlegen oder Ergänzen entstanden.

## [v1.0.1081] – 2026-12-08

### Geändert
- Mitwirken: Drei Prüfwerkzeuge für die innere Ordnung des Quelltexts entfallen samt ihren Tests: die Messung der Streuung in den Maßen der Dialoge, die Prüfung des Schreibrechts beim Umsehen, ohne zu speichern, und die Prüfung, dass nur ein Wechsel der Ansicht beim Neuzeichnen an den Anfang der Seite springt. Die Anwendung ändert sich dadurch nicht.

### Behoben
- Zertifikate: Ist bei einem Zertifikat mit zwei Signaturen die ML-DSA-65-Signatur ungültig und scheitert auch die Prüfung der Ed25519-Hälfte, etwa weil das Zertifikat abgelaufen ist oder die Signatur nicht stimmt, nennt das Prüfergebnis in Vivodepot, Lese-App und Studio jetzt beide Gründe. Vorher nannte es nur den Grund der ML-DSA-65-Signatur. Ein solches Zertifikat gilt weiterhin nicht, auch nicht als abgelaufenes Zertifikat. Das greift, sobald ein Ankerpaar hinterlegt ist.

## [v1.0.1080] – 2026-12-08

### Hinzugefügt
- Mitwirken: GOVERNANCE.md regelt, wer im Projekt entscheidet, was eine Maschine und was ein Mensch prüft, die drei Wege eines Moduls (eigenes Produkt, eigene Verbreitung mit Signatur, Beitrag zum Projekt), die Betreuung eines Moduls, den Widerspruch und die Lizenz der Beiträge. CONTRIBUTING.md nennt die Einstiege für Beiträge. Beide Dateien enthalten eine deutsche Lesefassung; verbindlich ist der englische Text.
- Mitwirken: Drei neue Vorlagen für Issues auf GitHub: „Objection“ für den Widerspruch gegen die Ablehnung eines Moduls, „Translate this module“ für die Übersetzung eines Sprachmoduls und „Map this field“ für die Zuordnung eines Feldes des Feldregisters zu einem Standard.
- Mitwirken: Wer eine Übersetzung oder Bearbeitung einer Vorlage von Vivodepot einreicht, räumt der Vivodepot GmbH mit einem Haken ein einfaches Nutzungsrecht ein. Wer Oberflächen- und Hilfetexte übersetzt, stellt sie mit einem Haken unter die EUPL-1.2. Ob die Person mit Name und ORCID genannt wird, entscheidet sie mit einem eigenen, freiwilligen Haken.
- Vorlagen: Der Hinweis zu Vorlagen von Vivodepot hat eine dritte Form für Übersetzungen und Bearbeitungen: „© Vivodepot GmbH und Beitragende“, auf Deutsch und Englisch.
- Feldregister: Vorschläge für Zuordnungen von außen prüft ein Werkzeug beim Eingang mit derselben Prüfung wie den Bestand. Die SSSOM-Tabelle und das JSON-LD nennen je Zuordnung, wer sie vorgeschlagen hat, und das Register als Stelle, die sie veröffentlicht. Namentlich genannt wird nur, wer zugestimmt hat.

### Geändert
- Öffnen älterer Dateien: Module, die Fassung 1079 in eine Datei mitgeschrieben hat, erkennt Vivodepot als von Vivodepot ausgeliefert.
- Dokumentation: Die Dokumentation der Module und Rechtsräume nennt für jede Art von Modul, die die Anwendung annimmt, dass sie es nur signiert annimmt.

### Behoben
- Feldregister: Das Auslieferungswerkzeug nimmt die Seiten der Bereiche und die Abholseite jeder Fassung des Feldregisters mit in das Paket. Vorher konnte ein Paket ohne Abholseite hinausgehen; der Link der Startseite lief dann ins Leere.
- Dokumentation: STANDARDS.md und INTEROPERABILITY.md beschreiben jetzt, dass Vivodepot einen Laborbefund (HL7 Europe Laboratory Report), einen Entlassbrief (HL7 Europe Hospital Discharge Report) oder eine Patientenkurzakte (International Patient Summary) als unverändertes Original einliest. Vorher stand dort, dieser Weg lese nichts ein.

## [v1.0.1079] – 2026-12-06

### Hinzugefügt
- Feldregister: Das Feldregister nennt Entsprechungen zum FHIR-Leitfaden International Patient Summary (IPS) 2.0.1. Entsprechungen zur European Patient Summary 1.0.0-ballot gelten höchstens als nahe Entsprechung, weil diese Fassung noch nicht fest ist.
- Feldregister: Die Zuordnungen gibt es zusätzlich als FHIR ConceptMap in den Fassungen R5 und R4.
- Stellenverzeichnis: Ein neues Werkzeug baut aus Organisationseinheiten im Standard XZuFi 2.2.0 ein Stellenverzeichnis außerhalb des Kerns, maschinenlesbar als JSON und je Stelle als vCard 4.0, dazu als PDF und QR-Code. Als Herausgeber von XZuFi nennt das Feldregister die Geschäfts- und Koordinierungsstelle FIM, wie das XRepository.
- Studio: Fragt eine Anfrage ein sensibles Feld ab, bietet das Studio neben dem Schlüsselpaar das Einmalpasswort als empfohlenen Weg an.
- Zertifikate: Vivodepot, Lese-App und Studio können Zertifikate mit zwei Signaturen prüfen, Ed25519 und ML-DSA-65 (FIPS 204). Ein solches Zertifikat gilt nur, wenn beide Signaturen gelten. Die Prüfung greift, sobald ein Ankerpaar hinterlegt ist.
- Lese-App: Die Lese-App wird je Rezept konfektioniert und trägt dann den Namen und die Domain des Produkts.

### Geändert
- Öffnen älterer Dateien: Module, die Fassung 1078 in eine Datei mitgeschrieben hat, erkennt Vivodepot als von Vivodepot ausgeliefert.
- Rechtsraum: Die Texte eines Rechtsraums stehen in eigenen Textsatz-Modulen je Sprache. Eine weitere Sprache entsteht durch ein weiteres Modul.

### Behoben
- Passwort: Wer ein neues Passwort aus den sechs Wörtern mit Leerzeichen oder anderen Trennzeichen eingibt, öffnet das Depot auch dann, wenn die Wörter später in anderer Schreibung eingegeben werden, zum Beispiel klein und mit Bindestrichen statt mit Leerzeichen. Das gilt für ein neues Depot, nach dem Passwortwechsel, nach dem Wiederherstellen mit dem Code und im Sub-Depot.
- Einlass: Vivodepot nimmt keine Module mehr an, deren Kennung wie ein eingebauter Name der Programmiersprache lautet, etwa „constructor“. Beim Laden eines Depots übernimmt Vivodepot solche Namen, etwa „__proto__“, nicht mehr als Schlüssel. Vorher konnte damit in eingebaute Objekte der Programmiersprache geschrieben werden statt ins Depot.

## [v1.0.1078] – 2026-12-05

### Hinzugefügt
- Formatmodule: Formatmodule schreiben und lesen jetzt vCard 4.0 (RFC 6350) und iCalendar (RFC 5545), neben JSON, XML und CSV. Aus den Einzelfeldern entsteht eine Karte, jede Listenzeile ergibt eine weitere; ein Datum wird ein ganztägiger Termin. Beim Einlesen über eine Listenzuordnung wird jede Karte und jeder Termin eine neue Zeile, vorhandene Einträge bleiben stehen. Listen lassen sich Zeile für Zeile zuordnen, in der Ausgabe wie beim Einlesen.

### Geändert
- Suche: Die Alltagswörter einer Situation kommen aus dem Sprachmodul. Eine neue Sprache bringt ihre Suchwörter mit ihrem Modul mit.
- Lese-App: Die englische Oberfläche vor dem Entschlüsseln kommt aus einem Sprachmodul mit eigenen Regeln für Sprachkennung (en-GB), Datumsformat und Trenner.
- Ausgaben nach Zuordnung: Bei Listen prüft Vivodepot jeden Eintrag einzeln anhand seiner Herkunft. Ein Eintrag aus einem geprüften Nachweis bleibt aus einer Selbstauskunft heraus und wird mit seiner Kennung gemeldet.

### Behoben
- Ein Logikmodul oder Datensatz, dessen Bereichs- oder Feldname einem Namen entspricht, den jedes Objekt von Haus aus trägt (etwa „constructor“), wird abgewiesen. Die Übernahme legt unter solchen Namen nichts im Depot ab.
- Der Zuschnitt für einen Empfängerkreis verarbeitet solche Bereichs-, Situations- und Feldnamen aus einer Depot-Datei sicher.
- Ein geöffnetes Depot behält seine Module für Rechtsraum und Sprache, auch wenn danach ein leerer Vor-Depot-Stapel eintrifft.
- Die Kopfleiste zeigt im Sub-Depot bei schmaler Breite (320 px) den Namen der vertretenen Person.
- Eine Notfallkarte ganz ohne Name und Nummer ergibt keine leere vCard mehr. Einzelne Zeilenumbrüche (CR) in vCard und ICS werden maskiert.

## [v1.0.1077] – 2026-12-04

Diese Fassung enthält auch die Änderungen der Fassung 1076, die nicht einzeln veröffentlicht wurde.

### Hinzugefügt
- Eingelesene medizinische Dokumente: Ein eingelesenes FHIR-Dokument in der Mappe hat den Knopf „Als PDF“. Im PDF steht alles, was die Ansicht zeigt.
- Einlesen aus PDF: Trägt eine PDF eine eingebettete Datei in einem Einlese-Format, liest Vivodepot sie wie die Datei selbst ein und legt die PDF zusätzlich als Dokument ab. Bringt ein Datensatz Personen mit, wählen Sie je Person, ob ein vorhandener Eintrag gemeint ist oder ein neuer entsteht.
- PDF-Ausgaben: Jede PDF-Ausgabe der App ist eine Archivfassung (PDF/A). Bereichs- und Gesamt-PDF tragen die Datei im anwendbaren Standard und die Datenfassung als Anhang; eine eigene Seite zeigt, was eingebettet ist.
- Übergabe: Eine Freigabe lässt sich zurücknehmen, solange die Stelle sie noch nicht abgerufen hat.
- Vorlagen: Vorlagen stehen nach Anlass geordnet, darin nach Herausgeber; jeder Anlass hat eine eigene Zwischenüberschrift.
- Über-Seite: Ein neuer Abschnitt „Nachweise“ nennt als ersten Eintrag das xShare Industry Label in Silber.
- Lese-App: Eine geöffnete Antwort lässt sich als PDF sichern und als QR-Serie zeigen.
- Studio: Eine eingegangene Antwort lässt sich als Datei (HL7 FHIR QuestionnaireResponse) und als PDF speichern und als QR zeigen. Module gehen als Antragsdatei an die Signierstelle, als Datei, PDF und QR-Code. Eine Anfrage, die nicht in einen QR-Code passt, erscheint als Serie „Teil i von n“, dazu gibt es einen Aushang als PDF.

### Geändert
- Gestaltung: Die Bereichsseite zeigt ihre Abschnitte mit Stand in der Seitenleiste. Am Rechner haben Knöpfe und Navigationszeilen ein festes, kompaktes Maß; am Handy bleibt jede Trefferfläche groß genug für den Finger. Auswahlfelder sehen aus wie Freitextfelder.
- Fenster: Am Handy öffnet jedes Fenster als Blatt von unten.
- Entfernen: Der Knopf „Entfernen“ in den Zeilen von Unterlagen, Mappe und Einträgen steht in Warnfarbe am rechten Zeilenrand. Fragt Vivodepot vor einem unumkehrbaren Entfernen nach, ist „Abbrechen“ dort der Hauptknopf.
- Felder: Kästchen und Auswahlknöpfe tragen die Farbe des Erscheinungsbilds. Der Schalter „auch im Druck“ steht als eigene Zeile unter der Angabe. Am Handy trennt die Bereichsliste lange Wörter nach Silben.
- Studio: Jeder Text des Studios kommt aus einem Sprachmodul.
- Nachtmodus: Die Schrift ist etwas heller; die grauen Beispieltexte in leeren Feldern lesen sich dadurch gut. Leere Kästchen stehen auf der dunklen Feldfläche.
- Texte: Überschriften, Beschriftungen, Feldfragen und Knöpfe sind sachlich und in gängigen Begriffen formuliert, auf Deutsch und Englisch. Wo „Werte“ eine Angabe meinte, steht jetzt „Daten“ oder „Angaben“.
- Depot anlegen: Wer den Schritt mit dem Wiederherstellungs-Code verlässt, ohne den Code abzutippen, liest danach, dass noch kein Code eingerichtet ist und was das bei einem vergessenen Passwort heißt. Ein Passwort-Vorschlag enthält kein Wort zweimal.
- Lese-App: Formate, Tag- und Nachtansicht und die Sprachwahl folgen den Modulen. Die Seitenleiste zeigt lange Bereichsnamen.

### Behoben
- Der Dialog „Freigabe-Link einlesen“ schließt nach dem Empfang.
- Das Lösch-Fenster eines geteilten Eintrags bietet an, die Freigabe zurückzunehmen.
- Ein Blatt druckt eine geschützte Angabe nur, wenn Sie sie mit „auch im Druck“ freigeben, und nennt vor dem Druck die Zahl der Angaben, die nicht gedruckt werden.
- Die Lese-App zeigt das Personenregister einer englischen Datei auf Englisch.
- Im Studio bricht ein langer Feldname um.
- Ein Sichern ohne Eingabe ändert die Herkunft der Angaben nicht.
- In der englischen Fassung tragen Dateinamen kein deutsches Wort mehr.

## [v1.0.1074] – 2026-11-27

### Hinzugefügt
- Erst umsehen: „Erst umsehen, ohne zu speichern“ zeigt jetzt in allen Bereichen ein gefülltes Beispiel statt leerer Seiten, in allen vier Produkten, auf Deutsch und Englisch. Über jeder Ansicht steht „Erfundenes Beispiel. Nichts davon wird gespeichert oder übernommen. Ihr eigenes Depot beginnt leer.“ Die Felder des Beispiels lassen sich nicht bearbeiten. Der Knopf „Eigenes Depot anlegen“ beginnt ein leeres Depot und führt danach in den Bereich zurück, der offen war.

### Geändert
- Gestaltung: Eingabefelder haben jetzt einen feinen Rahmen ringsum statt einer Linie darunter; die Fläche bleibt leicht getönt. Die Überschriften der Gruppen in der Seitenleiste stehen eine Stufe größer. Abstände, Rundungen und Schriftgewichte folgen jetzt der freigegebenen Gestaltungsvorlage.
- Depot anlegen: Das Angebot im Schritt „Passwort festlegen“ heißt „Oder lassen Sie sich ein Passwort vorschlagen“. Die Anzeige der Passwort-Stärke nennt nur noch die Stufe (schwach, mittel, stark), ohne Ratschlag; das gilt auch beim Wechsel des Passworts und bei Freigaben. Die Hinweise auf weit verbreitete Passwörter und auf Umlaute bleiben.
- Fußzeile der PDF-Ausgaben: Sind keine Erweiterungen eingebunden, steht dazu nichts mehr in der Fußzeile.
- Feldregister: Die Seite eines Feldes nennt unter jeder Entsprechung auch den Standard mit Fassung und den Prüfstand, auf Deutsch und Englisch.

### Behoben
- Am Handy stand nach dem Speichern einer Sicherungskopie in der Kopfleiste nur der Knopf „Ja, angekommen“. Jetzt steht die Frage „Datei angekommen?“ davor.
- Eine Bereichsseite lässt sich aus dem Browser drucken; vorher kam ein leeres Blatt heraus.

## [v1.0.1073] – 2026-11-25

Diese Fassung enthält auch die Änderungen der Fassungen 1071 und 1072, die nicht einzeln veröffentlicht wurden.

### Hinzugefügt
- Depot anlegen: Der erste Schritt heißt „Passwort festlegen“. Sie tragen ein eigenes Passwort ein und wiederholen es; die Mindestlänge von zwölf Zeichen steht am Feld. Wer lieber einen Vorschlag möchte, wählt „Oder lassen Sie sich eines vorschlagen“ und bekommt sechs Wörter mit Probe und Druckknopf.

### Geändert
- Sechs Wörter: Wer die Wörter ohne Leerzeichen aneinander schreibt, besteht in der Anwendung die Probe und öffnet das Depot; in der Lese-App braucht es weiter Trenner zwischen den Wörtern. Der Wiederherstellungs-Code nimmt auch Unterstrich, Komma, Semikolon und Schrägstrich als Trenner an; ist er zu kurz oder zu lang, nennt die Meldung die Zahl der Zeichen.
- Meldungen auf dem ersten Weg: Fehlen beim Anlegen Vor- und Nachname, stehen beide Meldungen zugleich am Feld. Ein Datum mit Buchstaben oder ein Tag, den es nicht gibt, wird benannt. Eine Sicherungskopie als Download nennt ihr Datum und bittet, den Download-Ordner zu prüfen.

## [v1.0.1070] – 2026-11-20

### Hinzugefügt
- Öffnen-Schirm: Ist die Anwendung als Datei geöffnet, nennt der Schirm zum Öffnen des Depots ihre Fassung: „Diese Version ist vom … Ihre Daten bleiben bei einer Aktualisierung erhalten.“ Darunter steht der Link „Aktuelle Version auf … ansehen“; er öffnet diese Website in einem neuen Tab, bei Vivodepot vivodepot.de. Ist die Fassung älter als 30 Tage, ist der Satz als Hinweis hervorgehoben. In einer Anwendung, die über das Netz aufgerufen wird, entfällt die Zeile.
- Öffnen-Schirm: „Neues Depot anlegen“ führt direkt in denselben Dialog wie „Depot anlegen“ auf dem Startschirm.

## [v1.0.1069] – 2026-11-19

### Hinzugefügt
- Studio: Die Seite „Vorlage gesichert“ ist neu aufgebaut. Oben steht „Teilen mit Personen“ mit „Anfrage für Personen erstellen“. Ist die Anfrage signiert, steht dort „Link kopieren“. Darunter steht „Weitergeben an andere Stellen“ mit der Vorlage als Datei und dem Link zur Vorlage. Danach folgt „Speichern“ mit „Als Datei speichern“ und „Als PDF“.
- Einlesen: Eine Geburtsurkunde (Antwort des Geburtenregisters nach XPersonenstand) lässt sich ins geöffnete Depot einlesen. Stehen auf der Urkunde Ihr Name und Ihr Geburtsdatum, zeigt die Anwendung „Name auf der Urkunde: … ✓“ und übernimmt die Angaben. Steht eine andere Person darauf, kommt die Urkunde mit „Als Unterlage übernehmen“ in Ihr Depot. Verwalten Sie ein Depot für diese Person, können Sie mit „In … Depot einlesen“ dorthin wechseln und die Urkunde dort einlesen.
- Suche: Felder sind über ihren Namen auffindbar, in der Sprache der Oberfläche. Der Treffer nennt Bereich und Feld und öffnet den passenden Abschnitt.

### Geändert
- Studio: Die Wege nach dem Sichern („Link kopieren“, „Als Datei speichern“, „Als PDF“) sind ganze Listenzeilen mit dem Aktionswort rechts. Die ganze Zeile ist der Knopf. „Kopieren“ wird zu „Kopiert ✓“. „Als Datei speichern“ und „Als PDF“ zeigen „Gespeichert ✓“ und speichern auf Druck noch einmal.
- Studio: Der QR-Code der Vorlage steht nicht mehr auf der Seite „Vorlage gesichert“; er geht beim Sichern weiter als Bilddatei hinaus, und sein Link steht im PDF. Unter „Teilen mit Personen“ steht noch kein QR-Code der Anfrage zum Aushängen; geben Sie dort den Link der Anfrage weiter.

### Behoben
- Einhängen eines Sub-Depots: Wird eine Datei abgewiesen, nennt die Anwendung jetzt in jedem Fall den Grund, neu zum Beispiel „Dieses Depot ist schon in Ihrer Verwaltung. Sie finden es unter Ihren Sub-Depots.“ Vorher stand in einigen Fällen ein technischer Fehlertext.

## [v1.0.1065] – 2026-11-17

### Hinzugefügt
- Einlesen: Einlesen ist eine eigene Seite mit Ablagefläche, den Wegen zum Einlesen und einer Zeile, die nennt, was erkannt wurde.
- Suche: Die Suche öffnet als Palette. Sie findet eigene Angaben, Dokumente, Befehle und Gruppen an einer Stelle, jeweils mit Pfad; eingelesene Angaben tragen ein Quellen-Zeichen und nennen die Stelle. Mit Enter öffnen Sie den Treffer.
- Handy: Am Handy führt eine Leiste mit vier Reitern durch die Anwendung: Übersicht, Bereiche, Einlesen, Herausgeben.
- Einstellungen: Barrierefreiheit steht als erster Abschnitt der Einstellungen. Das Vorlesen bleibt in der Leiste im Kopf.
- Über Vivodepot: Die Seite „Standards und Vereinbarungen“ listet die Standards aus dem Standards-Register.
- Anfragen: In einer Anfrage schalten Sie jede Angabe einzeln. Sie senden die Antwort, lehnen die Anfrage ab oder öffnen sie wieder. Anfragen und Vorlagen haben eine eigene Abholseite unter `share/anfrage.html`.
- Studio: Beim Start wählen Sie in einer Liste, was Sie anlegen; die Beispiele sind aus Sicht der Stelle geschrieben. Neben der Vorlage steht die Vorschau.
- Studio: „Vorlage sichern“ gibt je Bereich die Datei im anwendbaren Standard aus, dazu ein PDF und einen QR-Code, und legt die Entwurfsdatei bei. Die gesicherte Vorlage öffnet wieder zum Ändern. Ein Schalter wechselt zwischen „Vorlage“ und „Vorschau der Anfrage“.
- Studio: Nach dem Sichern zeigt die Seite „Gesichert“ die Knöpfe „Einreichen“ und „Anfrage veröffentlichen“ und darunter den Ablauf der Einreichung in vier Schritten. Die gesicherte Vorlage geben Sie an Personen (Link kopieren, QR-Code) oder bewahren sie auf (als Datei, als PDF).
- Rundgang: Der Rundgang zeigt die Ansichten des Studios.

### Geändert
- Eintragen: Liste und Detail stehen nebeneinander statt auf einer Formularseite. Eingelesenes und von anderen Eingetragenes zeigt seine Herkunft am Feld; der Knopf „Herausgeben“ steht im Kopf des Details.
- Herkunft: Eigene Angaben tragen kein Zeichen. Eingelesenes trägt ein Zeichen und nennt die Stelle. Die Suche führt keine Zeile „Eingetragen ohne Namensvermerk“ mehr.
- Herausgeben: Ein Anlass erscheint als Aufgabenliste mit dem Kasten „Herausgeben“.
- Herausgegeben: Das Herausgegebene steht als Tabelle, die Gültigkeit in der Dokumentliste.
- Kopfleiste: Die Suche trägt ein Kürzel, Einlesen und Herausgeben stehen oben, das Logo steht auf einem Quadrat mit gerundeten Ecken; auf sehr schmalen Bildschirmen weicht nur der Schriftzug, das Zeichen bleibt. Bei 1280 Pixel Breite steht das Suchfeld in der Kopfleiste; dafür blendet die Leiste zuerst den Text des Speicherstatus aus, der Haken bleibt. Wird es enger, wechselt die Suche in die Seitenleiste, und Einlesen und Herausgeben rücken unter „Mehr“. Der Leitsatz steht im Einstieg.
- Depot-Wechsler: Die Pille oben zeigt die Initialen des offenen Depots. Das Menü beginnt mit „Depot wechseln“, Ihrem Depot und jedem Depot, das Sie verwalten, jeweils mit Ihrer Rolle, darunter „Sub-Depot anlegen“.
- Sub-Depot: Ein Streifen im kräftigen Ton und eine Kontextzeile mit der Rolle der Person aus der Beziehung zeigen, in wessen Depot Sie sind.
- Studio: Die Arbeitsfläche hat auf allen Breiten einen Hauptknopf im Kopf; der Schalter „Vorlage | Vorschau der Anfrage“ steht unter den Reitern; das Band mit den Schritten zur Einreichung entfällt, Einreichen bleibt über „Fertigstellen und einreichen“ und nach dem Sichern. Am Telefon sitzt der Hauptknopf im Kopf, der Entwurf unter der Vorlage, eine Meldung ersetzt die Statuszeile. Die Datenfeld-Zeile ist neu gefasst, Beschriftungen sind gekürzt.
- Anfrage: Der Schutztext der Zeile zum Antwort-Passwort sagt „etwa“.

## [v1.0.1061] – 2026-11-15

### Geändert
- Sub-Depot: Welches Depot geöffnet ist, sehen Sie am Namen oben in der Kopfleiste. In einem Sub-Depot führt
  „Zurück zu meinem Depot“ im Depot-Menü in Ihr eigenes Depot.

## [v1.0.1060] – 2026-11-14

### Hinzugefügt
- Patientenkurzakte einlesen: Trägt ein Eintrag mehrere Codes, bleiben alle erhalten. Was sich nicht lesen lässt, sehen
  Sie in der Vorschau unter „Nicht übernommen“.
- Studio: Eine Vorlage sichern Sie mit „Vorlage sichern“ als Vorlage, als HL7 FHIR R4 Questionnaire und als lesbares PDF,
  das beide Dateien trägt. Entwurf, Assistent und Blatt gehen ebenso als Questionnaire mit PDF hinaus, Bereiche,
  Institutionsarten und Rechtsraum-Typen als HL7 FHIR R4 CodeSystem mit PDF.
- Studio: Bausteine setzen Sie per Ziehen und Ablegen, mit Maus oder Finger. Jede Karte trägt ein Menü zum Bearbeiten,
  Verschieben und Entfernen.
- Sicher weitergeben: Unter „Weitere Angaben“ wählen Sie den Empfänger, „Für Personen“ oder „Für Fachsysteme“. Darunter
  steht, was der Link bewirkt: Eine Person lädt die Datei herunter, das Programm einer Stelle ruft sie ab. Der Link
  beginnt mit der Abholseite `https://share.vivodepot.de/empfangen.html`. Die Anwendung liest Links mit und
  ohne Abholseite. Der Link folgt HL7 SMART Health Links (SMART Health Cards and Links IG 1.0.0,
  STU 1). Die Schritte heißen nach dem, was Sie tun: „1. Datei speichern“, „2. Datei hochladen“, „Link erstellen“.
  Den Knopf für den Pod sehen Sie nur, wenn ein Pod eingerichtet ist.
- Personen, die etwas sehen dürfen: Im Dialog eines Kreises stehen unter „Diese vertraulichen Angaben auch weitergeben:“
  die geschützten Angaben seiner Bereiche, ohne Häkchen. Was Sie dort wählen, geht nur an diesen Kreis. Im Depot bleibt die
  Angabe geschützt.

### Geändert
- Herausgeben: Sie sehen zuerst die Angaben, die hinausgehen, und wählen danach die Form der Übergabe. Jede Form nennt,
  wie viele Angaben sie trägt.
- Anlass-Blatt: „Als PDF“ und „Diese Zusammenstellung herausgeben“ stehen am Ende des Blatts.
- Patientenkurzakte: Ein eingelesener Eintrag geht mit seiner Quelle hinaus, etwa der Praxis, die den Medikationsplan
  ausgestellt hat. Was Sie selbst eingetragen haben, bleibt Ihre Angabe.
- Nach dem Anlegen: Statt der Meldung „Ihre Datei ist nicht aktuell“ sehen Sie „Sicherungskopie: noch keine“ mit dem
  Knopf „Sicherungskopie erstellen“, auch als Zeile auf der Übersicht, sobald Ihr Depot Angaben trägt. Nach dem Öffnen steht „Ihr Depot ist geöffnet.“
- Der Hinweis „im Bereich öffnen“ führt Sie zum Feld: Die Karte klappt auf, und das Feld ist markiert. Auf Geräten mit
  Touch-Bedienung steht der Hinweis dauerhaft an der Zeile.
- Beispielansicht: Nach dem Verlassen öffnet sich das Start-Depot wieder, und Beispieltexte sind von Ihren Eingaben zu
  unterscheiden.
- Sprachwahl: Sie finden sie im Menü unter der Hilfe.
- Mehrfach-Angaben: Entfernen Sie einen Eintrag, können Sie das mit „Rückgängig“ zurücknehmen.
- Nach einer Aktualisierung: Ist kein Depot offen und nichts eingegeben, sehen Sie beim ersten Aufruf schon die neue Fassung.
- Studio: Im einfachen Weg ist die Ansprechperson freiwillig, Eingaben bleiben beim Schrittwechsel stehen, und das Ergebnis
  steht in Karten. Die Rechtsform steht im Einreichen-Dialog dort, wo sie verlangt wird.
- Dateiformat: Die Schemastufe ist jetzt 100. Ein Kreis kann Freigaben für geschützte Angaben tragen. Eine ältere Fassung
  der Anwendung öffnet eine Datei der Stufe 100 nur lesend (`docs/format/SPEZIFIKATION.md`).

### Behoben
- Passwort aus sechs Wörtern: Das vorgeschlagene Passwort gilt, gleich ob Sie die Wörter mit Bindestrich, Leerzeichen,
  Unterstrich, Punkt, Komma, Semikolon oder Schrägstrich trennen und in welcher Schreibung Sie sie tippen.
- Mehrfach-Angaben: Getippter Text geht beim Speichern nicht mehr verloren, auch ohne vorher Enter zu drücken.
- Beispielansicht: Ablaufdaten und „Ausdrücklich keine …“ gehen beim Anlegen Ihres Depots mit.
- Einlesen: Eigene Ausgaben im xoev-Format und im FIM-Format erkennt die Anwendung wieder, ohne dass Sie das Format wählen.
- Widerrufs-Beleg (PDF): Die Kennung steht ungebrochen in einer Zeile.
- Zertifikate für Einrichtungen: Die Gültigkeit steht in den Feldern validFrom und validUntil des Standards W3C Verifiable
  Credentials Data Model v2.0; ältere Zertifikate gelten weiter. Geht die Uhr eines Geräts bis zu fünf Minuten nach, gilt
  ein frisch ausgestelltes Zertifikat trotzdem. Die Datei des Zertifikats ist ein EnvelopedVerifiableCredential nach
  demselben Standard.
- Zurück im Browser: Die Schaltfläche führt eine Ansicht zurück. Bisher verließ sie die Anwendung, und Ihr Depot war danach
  geschlossen.

## [v1.0.1053] – 2026-11-11

### Geändert
- Telefon (390 px): Der Menü-Knopf in der Kopfzeile bleibt in voller Größe. Die Pille „Beispielansicht“ bleibt einzeilig.
- Schrift: Alle Schriftgrößen der Anwendung folgen jetzt einer Größenleiter aus elf Stufen. Auf dem Telefon gelten eigene Größen: Anzeige und Seitentitel sind kleiner, Fließtext, Eingaben, Beschriftungen, Knöpfe und Navigation größer. Die Einstellung „Schriftgröße“ in der Anwendung bleibt wirksam.
- Englische Oberfläche: Vor dem Öffnen Ihres Depots sehen Sie die Schaltfläche „Open“ und die Begrüßung „Welcome back.“ jetzt auf Englisch.

## [v1.0.1052] – 2026-11-10

### Hinzugefügt
- Migration: Schlägt eine Migration fehl, können Sie eine Fehlerbeschreibung speichern. Die Datei enthält keine Inhalte
  aus Ihrem Depot.

### Geändert
- Ruhende Bereiche: Wer in einen ruhenden Bereich schreibt, sieht ihn sofort.
- Pod-Sicherung: Sie sehen eine Erfolgsmeldung erst, wenn die Anwendung die Kopie aus dem Pod zurückgelesen und zur
  Probe geöffnet hat.
- Englische Oberfläche: Ältere Texte folgen jetzt dem deutschen Stand. Bei genau 1 stehen Meldungen mit Zahl und Verb,
  etwa „1 new entry will be added“, in der Einzahl, im Deutschen ebenso.
- Stellen: Sie lesen Ihr Aktenzeichen nicht mehr im lesbaren Kopf einer Antwort, sondern nach dem Entschlüsseln im Datensatz
  (`anfrage.vorgang`); im Kopf steht eine zufällige Kennung der Antwort. Antworten bis v1050 öffnen Lese-App und Studio weiter.
  Ordnen Sie Antworten mit eigener Software nach dem Kopf zu, nehmen Sie dafür künftig `anfrage.vorgang` aus dem
  entschlüsselten Datensatz (`docs/REQUESTS-AND-RESPONSES.md`).
- Stellen: Gibt die Person die Antwort als Datei heraus, heißt sie jetzt mit Datum und den ersten sechs Zeichen der Kennung aus dem
  Kopf, etwa `Vivodepot_Antwort_2026-11-04_a4WHfF.jwe`, statt mit Ihrem Aktenzeichen. Holen Sie die Antwort über einen Link ab,
  heißt die gespeicherte Datei `freigabe-<JJJJ-MM-TT>.jwe`. Ihr Aktenzeichen lesen Sie nach dem
  Entschlüsseln im Datensatz (`anfrage.vorgang`).

### Behoben
- Eingabe und Einlesen: Ein mehrdeutiger Begriff bekommt keinen Code mehr, er bleibt Text. „Penicillin“ wurde bis v1.0.1047 zu
  „Benzylpenicillin“ mit dem Code J01CE01, obwohl der Begriff in der ATC-Liste drei Codes trifft.

## [v1.0.1047] – 2026-11-07

### Behoben
- Kind-Datei im Pod: In v1.0.1045 und v1.0.1046 legte die Anwendung die Kind-Datei im Pod immer ohne Ablauf ab, auch wenn
  das Geburtsdatum des Kindes eingetragen war. Was der Abschnitt v1.0.1046 zum Ablauf mit eingetragenem Geburtsdatum sagt,
  traf nicht zu. Jetzt nimmt die Anwendung das Geburtsjahr aus der Person, die mit dem Sub-Depot verknüpft ist, und legt
  die Kind-Datei nie ohne Ablauf ab. Die Ablage läuft mit Ablauf des 31. Dezember des Jahres ab, in dem das Kind 24 wird.
  Ist keine Person mit Geburtsjahr verknüpft, zeigt die Anwendung statt des Knopfs „Im Pod ablegen“ einen Hinweis und die
  Auswahl „Person verknüpfen“ aus „Meine Menschen“. Liegt eine Kind-Datei schon ohne Ablauf im Pod, trägt die Anwendung
  mit „Ablauf nachtragen“ den Ablauf nach, sobald eine Person mit Geburtsjahr verknüpft ist.

### Sicherheit
- VD-SEC-011 (hoch): Behoben, Hinweis nachgetragen mit v1047.
  Fehler: Über eine fremde Depot-Datei ließ sich die Herkunftsangabe im PDF-Fuß fälschen. Ein Modul, das sich selbst als
  geprüft auswies, erschien als „alle geprüft“; eines, das sich als „ab Werk“ auswies, fehlte in der Herkunft. In der
  Lese-App konnte ein unsigniertes Modul nicht-deutscher Sprache aus der Datei den amtlichen Titel eines Erbschein-Dokuments
  ändern; der Empfänger sah ihn als Überschrift über Teil A.
  Behebung: Ob ein Modul geprüft oder ab Werk ist, ergibt sich beim Öffnen aus der nachgeprüften Signatur oder aus seinem
  Inhalt, nie aus Angaben im Modul selbst; in der Lese-App gilt das seit v920. Einen geschützten Titel setzt in der
  Lese-App nur ein Modul ab Werk oder ein Modul, dessen Signatur über die eigene Prüfkette von Vivodepot nachgeprüft ist.
  Betroffen: die Anwendung in den vor v920 ausgelieferten Fassungen (zuletzt v919), die Lese-App in den vor v917
  ausgelieferten Fassungen (zuletzt v857).
  Abhilfe: Ein PDF, das vor v920 aus einer fremden Datei erzeugt wurde, mit der aktuellen Fassung neu erzeugen. Für die
  Lese-App nichts; seit v917 gilt die Korrektur des Titels.
- VD-SEC-032 (hoch): Behoben, Hinweis nachgetragen mit v1047.
  Fehler: In der Lese-App galt eine Angehörigen-Vorlage oder Situation aus einer fremden Depot-Datei als geprüft, wenn
  sie sich selbst so auswies, und ersetzte dann das Blatt gleicher Kennung, das das Produkt mitgeschrieben hatte. Der
  Empfänger sah an dieser Stelle ein vom Absender gewähltes Blatt, ohne den Hinweis „Nicht geprüfte Vorlage“.
  Behebung: In der Lese-App ist ein Modul aus der Datei immer ungeprüft und ersetzt nie ein mitgeschriebenes Blatt;
  Vertrauen ergibt sich nie aus Angaben im Modul selbst.
  Betroffen: die Lese-App in den vor v920 ausgelieferten Fassungen (zuletzt v919).
  Abhilfe: Für die Lese-App nichts; seit v920 gilt die Korrektur.

## [v1.0.1046] – 2026-11-07

### Hinzugefügt
- Anfragen: Verweist eine erfragte Angabe auf eine Person oder Institution, nennt die Anwendung sie in der Antwort mit Namen.
  Nennt eine Anfrage ein Dateiformat und gibt es ein passendes Ausgabe-Format-Modul, legt die Anwendung der Antwort
  eine Datei in diesem Format bei, nur mit den freigegebenen Angaben. Ein Format-Modul kann die Datei jetzt auch als CSV
  schreiben. In der Lese-App sichert die Stelle diese Datei mit „Für Ihr Verfahren sichern“.

### Behoben
- Kind-Datei im Pod: Ist das Geburtsdatum des Kindes eingetragen, läuft eine neue Ablage im Pod am 31. Dezember des Jahres ab,
  in dem das Kind 24 wird, nicht mehr am 24. Geburtstag; ohne Geburtsdatum läuft sie nicht ab. Bisher konnte der
  Pod-Anbieter aus der Ablaufliste und dem Grant das genaue Geburtsdatum des Kindes ablesen, jetzt höchstens das Geburtsjahr.
  In v1.0.1045 hieß es, die Ablage laufe nicht von selbst ab; mit eingetragenem Geburtsdatum lief sie dort schon zum
  24. Geburtstag ab. Wurde die Kind-Datei mit v1.0.1045 und eingetragenem Geburtsdatum im Pod abgelegt, ersetzt jedes weitere
  Sichern nur die Datei; Ablaufliste und Grant beim Pod-Anbieter behalten dort den 24. Geburtstag.
- Wer die Vorführung ansieht, liest in der Schluss-Szene jetzt, dass die Anwendung von sich aus keine Daten aus dem Depot an
  einen Server sendet und ihre Content-Security-Policy Abrufe per Skript sperrt. Bisher hieß es, die Anwendung baue keine
  Netzverbindung auf; die Wege, die die Person selbst auslöst, etwa die Ablage im Pod oder das Teilen, waren damit nicht
  erfasst.

## [v1.0.1045] – 2026-11-07

Diese Fassung enthält auch die Änderungen der Fassungen v1041 bis v1044, die nicht eigens ausgeliefert wurden.

### Hinzugefügt
- Export für die Verwaltung: Ein Format-Modul kann jetzt Angaben für einen Antrag verlangen, die das Depot nicht dauerhaft
  führt, und Regeln des Antragsformats mitbringen. Fehlt eine verlangte Angabe oder verletzt die Datei eine dieser Regeln,
  speichert Vivodepot keine Datei und sagt das.
- Kind-Datei: Neben Datei und Ausgabe kann die Kind-Datei jetzt im eigenen Solid Pod liegen, unter einer festen Adresse und
  nur für die WebID des Kindes lesbar. Jedes Aktualisieren der Kind-Datei ersetzt den Stand dort, jeweils mit Bestätigung in
  der Pod-Brücke; hat sich die Datei im Pod inzwischen geändert, meldet die Anwendung den Konflikt, statt zu überschreiben.
  Die Ablage im Pod läuft nicht von selbst ab; die Person kann sie in der Pod-Brücke jederzeit zurücknehmen.
- Die Pod-Brücke zeigt im Browser-Tab das Zeichen der Anwendung.

### Geändert
- Standardvorlagen: Unter der Quellzeile jeder signierten Standardvorlage steht jetzt, dass Vivodepot den Text der Stelle
  unverändert wiedergibt und mit einem eigenen Schlüssel signiert. Die Stelle selbst hat nicht signiert.
- Teilen per Link: „Einmal abrufbar“ steht nur noch bei Links über die voreingestellte Ablage, denn nur sie löscht die Datei
  beim ersten Abruf. Bei einer anderen Ablage oder einem Pod steht sichtbar „Nicht einmalig“.
- Pod: Das Verzeichnis der Ablagen liegt im Pod nur noch verschlüsselt. Ablagen, Verzeichnis und Ablaufliste stehen in neutralen
  Ordnern, die die Art der Ablage nicht verraten. Ohne Grant-Dienst des Pods legt die Brücke keinen Grant mehr im Pod ab; den
  Zugriff gibt die Zugriffsregel. Ablagen aus Ordnern früherer Fassungen nimmt die Brücke weiter zurück.
- Pod: Die Brücke schreibt Verzeichnis und Ablaufliste erst nach „Ablegen“. Kommt ein Auftrag aus der Anwendung, löscht sie abgelaufene Ablagen
  samt Grant schon vorher, auch wenn danach „Nicht ablegen“ gewählt wird.
- Pod: Der Hinweis zum Pod-Betreiber nennt, was neben jeder verschlüsselten Datei steht, dass ein Link als Freigabe-Link
  erkennbar ist und dass die Ablagen an den übrigen Angaben ablesbar sind. Die Wahl der Ablageart ist eine Auswahl mit Karten.

### Behoben
- Vorlagen: Wird der Schlüssel eines Herausgebers widerrufen, gilt das beim nächsten Öffnen des Depots auch für Vorlagen, die
  schon eingelesen sind.
- Import: Eine Meldebescheinigung nach XMeld 26.11 wird gelesen, mit Namen und der Anschrift der Hauptwohnung. Bisher blieben
  Vorname, Nachname und Geburtsname leer.
- Pod: Lagen im Browser Ablagen, geschah bei „Nein, abmelden“ vor dem Bestätigen des Speichers nichts Sichtbares. Die Rückfrage
  erscheint jetzt auch vor dem Bestätigen.
- Pod: Ablagen lassen sich auch in einem anderen Browser und ohne Auftrag aus der Anwendung zurücknehmen. Die Brücke liest dafür
  den Ablageordner und bietet an, was das Verzeichnis dieses Browsers nicht kennt; bis zum Klick schreibt sie nichts in den Pod.
- Pod: Lässt sich der Grant für eine Stelle nicht bilden, etwa weil der Posteingang oder der Zweck keine https-Adresse ist, legt die Brücke
  jetzt nichts ab.
- Pod: Scheitert nach dem Ablegen ein Schritt (etwa der Grant-Dienst), nimmt die Brücke Ablage und Grant zurück, statt sie ohne
  Ablauf liegen zu lassen.
- Pod: Grant-Dateien früherer Fassungen, die im Klartext unter `grants/` lagen, räumt die Brücke nach dem Bestätigen des
  Speichers ab.

## [v1.0.1040] – 2026-11-05

### Hinzugefügt
- Die Patient Summary lässt sich über „Link senden“ weitergeben, neben der Datei.
- Der Leerzustand der Sub-Depots zeigt ein Zeichen und „Noch keine Sub-Depots.“ („No sub-depots yet.“). Ein Schloss an jeder
  aktiven Karte sagt, dass das Sub-Depot ein eigenes Passwort hat.
- Für das Antwortformat auf eine Anfrage gibt es ein Schema (`antwort-schema.json` unter `docs/template-generator/`), gegen das
  die Antwort der Anwendung geprüft wird. Wer eine Antwort einliest, kann sie damit prüfen und die Angaben übernehmen, statt sie
  abzutippen.

### Geändert
- Listeneinträge stehen am Bildschirm mit der Beschriftung über ihrem Wert, beides in normalem Gewicht, ohne Doppelpunkt und
  Trennpunkt. Am schmalen Bildschirm bricht die Zeile um, sodass der Text die ganze Breite hat und die Knöpfe darunter stehen. Die
  Ausgaben als Text (PDF, Notfallblatt, Export) bleiben unverändert.
- PDF: Im Gesamt- und Bereichs-PDF steht ein Listenfeld als Block je Eintrag, eine Zeile je Unterfeld, mit Abstand zwischen den
  Einträgen. Eine Beschriftung, die schon auf „?“, „!“ oder „:“ endet, bekommt keinen weiteren Doppelpunkt, und die
  Unterbeschriftung wiederholt den Gruppennamen nicht. Der Fuß nennt ohne Erweiterung einmal „Erweiterungen: keine“; mit
  Erweiterungen heißt die Angabe „Erweiterungsstand: …“. Er bricht nur an den Trennpunkten, jede Angabe bleibt in einer Zeile.
- Anlegen: Die Zeile „Steht bei Ihren Einträgen.“ unter „Ihr Name“ entfällt. „Passwort bestätigen“ ist am Handy und auf breiten
  Bildschirmen sichtbar; Vor- und Nachname stehen nebeneinander unter „Ihr Name“.
- Der Hinweis „Auf dem Startbildschirm ablegen“ steht auf der Startseite nur auf Handy und Tablet.
- Die Hilfe zur Echtheit von Modulen und Vorlagen und der Hinweis zum befristeten Fach nennen den Produktnamen der Marke und
  sprechen
  nicht mehr von „der App“; unter einer Partnermarke steht deren Name.

### Behoben
- Im Sub-Depot landeten Änderungen, die während des Sicherns geschrieben wurden (ein eingelassenes Modul, ein Feldwert), still im
  Anker-Depot und fehlten im Sub-Depot. Jetzt bleiben sie im Sub-Depot.
- Beim Export der Patient Summary mit Sprachwahl und beim Export mit unbestätigter Urschrift fehlten angekreuzte sensible
  Felder, und zurückgehaltene Felder mit gespeicherter Freigabe gingen hinaus. Die Auswahl gilt jetzt bis nach dem Bau.
- Bei der Ablage außerhalb des Geräts (Pod) gingen neben der verschlüsselten Datei der Ort-Hinweis für Angehörige und die Zeitpunkte
  des Stands im Klartext mit; der Kopf der Antwort nannte die Stelle. Jetzt steht neben der verschlüsselten Depot-Datei nur, was zum
  Öffnen nötig ist. Offen ist noch: Die Brücke legt die Kopie des Verzeichnisses der Ablagen weiter unverschlüsselt im Pod ab.
  Der Ort-Hinweis bleibt in der Datei auf Ihrem Gerät; für Angehörige ändert sich nichts. Antworten an eine Stelle wies die Brücke
  zuvor ab; das ist behoben.
- Eine Anfrage nach Angaben aus einem Bereich, den das Depot nicht führt, zeigte rohe Feldkennungen, „Angabe(n)“ und
  „Das fehlt noch (0)“. Jetzt stehen diese Angaben unter „Das fehlt noch“ mit ihrem Namen in der Sprache der Oberfläche, der Marke „gibt es in diesem Depot nicht“ und dem Zweck der Stelle; die Zahl zählt sie mit.

## [v1.0.1007] – 2026-11-01

### Hinzugefügt
- Das Anlegen eines Depots hat zwei Schritte: „Schritt 1 von 2 · Passwort“ und „Schritt 2 von 2 · Wiederherstellungs-Code“.
  - Im ersten Schritt stehen sechs vorgeschlagene Wörter, mit „Andere Wörter“ zu wechseln und „Lieber ein eigenes Passwort
    wählen“ als Gegenweg. Der Satz dazu sagt, dass Sie das Passwort jetzt auf Papier aufschreiben sollen, weil es nicht zurückgeholt
    werden kann. Unter „Wörter zur Probe abtippen“ (bei eigenem Passwort „Passwort zur Probe abtippen“) zeigt die Anwendung, welches
    Wort abweicht („Wort 3 weicht ab.“), oder dass nur die Schreibung anders ist (klein, mit Bindestrichen).
  - Im zweiten Schritt steht der Code. „Fertig“ gilt erst, wenn Sie ihn abgetippt haben; ein falsches Zeichen wird benannt
    („In Gruppe 2 weicht Zeichen 3 ab. Angezeigt ist dort …“). „Später einrichten“ lässt den Code aus und sagt dazu: „Bis dahin
    öffnet nur Ihr Passwort das Depot.“ „Leeres Code-Blatt drucken“ druckt das Blatt zum Ausfüllen.
- Nach dem ersten Anlegen öffnet die Seite „Was möchten Sie erledigen?“. Fehlt der Wiederherstellungs-Code noch, steht darüber
  „Für dieses Depot ist kein Wiederherstellungs-Code eingerichtet. Wenn Sie das Passwort vergessen, gibt es keinen Weg zurück.“
  mit dem Knopf „Code einrichten“.
- Ein Datum steht in den Datumsfeldern der Bereiche und beim Ablegen eines Dokuments in drei Feldern: „Tag“, „Monat“, „Jahr“. In
  den Bereichen wird ein Datum, das es nicht gibt (31.02.), nicht gespeichert; die Meldung lautet „Bitte prüfen Sie Tag, Monat und Jahr.“
- Wo Sie eine Person wählen, öffnet „Neue Person anlegen“ eine Maske mit „Name“ und „Telefon“. Gibt es den Namen schon in „Meine
  Menschen“, fragt die Anwendung „Diese Person gibt es schon“ und bietet „Diese Person verwenden“ oder „Trotzdem neu anlegen“ an.
  Bei „Personen, die etwas sehen dürfen“ wählen Sie mit „Aus „Meine Menschen“ wählen“ oder legen mit „+ Neue Person“ an.
- Vor dem Druck der Notfallkarte als PDF fragt die Anwendung, wenn eine Person auf der Karte keine Telefonnummer hat: „Telefonnummer
  fehlt“ — „Für <Name> ist keine Telefonnummer hinterlegt. Auf der Karte steht dann nur der Name.“ Mit „Jetzt ergänzen“ öffnen Sie die
  Person, mit „Trotzdem drucken“ drucken Sie die Karte.
- Jede Sub-Depot-Karte zeigt unter „Verlauf“, was mit dem Sub-Depot geschah („Als Sub-Depot hinzugefügt“, „Zum ersten Mal angesehen“,
  „Als verschlüsselte Datei übergeben“, „Abgegeben“, „Beiseitegelegt“, „Widerspruch festgehalten“ und weitere), mit Zeitpunkt
  und, wo bekannt, wer es getan hat. „Herausgegeben“ nennt unter „Aus Sub-Depots“, welche Sub-Depots als Datei übergeben oder abgegeben
  wurden.
- Für ein Sub-Depot lässt sich eine Anweisung hinterlegen („Was soll mit diesem Sub-Depot geschehen, wenn Sie es nicht mehr
  verwalten können?“), im Anlege-Dialog und danach mit „Anweisung hinterlegen“ bzw. „Anweisung ändern“. Auf Wunsch gibt es ein Datum
  „Wann möchten Sie die Anweisung prüfen?“. Die Anweisung steht oben, wenn das Sub-Depot exportiert oder abgegeben wird.
- Beim Einlesen bietet die Anwendung für eine PDF „Als Dokument ablegen“ an („Eine PDF wird nicht eingelesen, aber Sie können sie
  ablegen.“). In jedem Bereich gibt es „Dokument ablegen (PDF, Foto)“. Eine Kontaktkarte, die beim automatischen Erkennen gefunden wird,
  wird eine neue Person; die Vorschau nennt jede Karte als „Neue Person in …“ mit Telefon und E-Mail. In die eigenen Angaben kommt eine
  Karte nur über „Kontaktkarte als meine eigenen Angaben übernehmen“.
- Wer einer Person einen Bereich freigibt, gibt jetzt auch die Dokumente dieses Bereichs mit, soweit sie nicht als vertraulich gelten.
  Über einen QR-Code geht keine Datei.
- Unter „Hinzugefügte Erweiterungen“ in den Einstellungen steht ein signierter Verweis auf ein KI-Modell auf dem Gerät als „Lokales
  KI-Modell“, schreibgeschützt, mit der Angabe „Herkunft laut Verweis: …“. Die Anwendung liefert kein Modell mit und startet keins.
- Die Pod-Brücke legt ein Verzeichnis der Ablagen zusätzlich in Ihrem eigenen Pod an. Vor dem Abmelden zeigt sie, wie viele
  Ablagen noch offen sind, und bietet „Alle zurücknehmen und abmelden“ oder „Abmelden, Ablagen bleiben im Pod“ an.
- Die Lese-App zeigt auf ihrer ersten Seite Links zum Impressum und zur Datenschutzerklärung.
- Die Abholseite von „Link senden“ trägt am Fuß Links zu Impressum und Datenschutz.

### Geändert
- Das Blatt zum Ausfüllen des Passworts heißt „Passwort-Blatt“ (vorher „Notfall-Blatt“): „Passwort-Blatt drucken“, „Passwort-Blatt zum
  Ausfüllen“.
- Sub-Depot: „Depot einhängen“ heißt „Depot-Datei aufnehmen“ (Bestätigung „Hinzufügen“), „Wofür eingehängte Depots da sind“ heißt „Was
  ein Sub-Depot ist“. „Versiegelt“ heißt „Verschlossen“, „Wieder versiegeln“ heißt „Wieder verschließen“. Die beiden Wege stehen als
  Zeilen einer Karte: „Neues Depot anlegen“ („für jemanden ohne Depot“) und „Depot-Datei aufnehmen“ („die Ihnen jemand gegeben hat“).
  Im Anlege-Dialog sagt ein Satz, dass die Wahl der Grundlage nichts einschränkt; wie weit Ihre Vertretung reicht, ergibt sich aus
  Vollmacht, Gerichtsbeschluss oder Gesetz.
- Im geöffneten Sub-Depot sprechen die Einführungen der Bereiche und das Deckblatt von „der Person“ („Name der Person“) statt von „Ihrem“
  Depot.
- Unter „Personen, die etwas sehen dürfen“ heißt „Fach in meiner Datei einrichten“ jetzt „Eigenes Passwort für diese Person einrichten“, entsprechend
  „Passwort dieser Person entfernen“. Die Frage „Was soll diese Person sehen dürfen?“ lautet „Welche Angaben darf diese Person sehen?“.
- Die Ansicht „Was möchten Sie erledigen?“ steht im Rahmen der Anwendung neben der Seitenleiste und beginnt mit „Wählen Sie einen Anlass.
  … zeigt Ihnen, was dafür im Depot wichtig ist.“
- Vorlesen nutzt nur Stimmen, die der Browser als auf dem Gerät installiert meldet. Hat das Gerät keine, bleibt es stumm und sagt:
  „Vorlesen ist hier aus: Auf diesem Gerät ist keine Stimme installiert, nur Stimmen aus dem Netz.“
- In einem Dokument aus einer unsignierten Erweiterung beginnt die Herkunftsangabe mit dem Satz „Diese Erweiterung ist unsigniert. Ihre
  Herkunft ist nicht geprüft.“ Eine Erweiterung ohne geprüfte Signatur kann sich keine eigene Prüfstufe mehr zuschreiben.
- Eingabefelder in Dialogen und das Feld zum Entsperren stehen in der Schrift und Farbe der Anwendung und wachsen mit „Schrift größer“;
  das Entsperrfeld ist mindestens 44 Pixel hoch und hat einen deutlicheren Rahmen. Platzhaltertexte stehen nicht mehr kursiv.
  Lange Gruppentitel werden getrennt, damit die Ansicht bei 320 Pixel Breite nicht verbreitert wird.

### Behoben
- Pro, Deutsch: Der Knopf „English“ vor dem Depot zeigte die Startseite von Vivodepot Privat. Er zeigt jetzt die von Pro.
- Eine einzelne Kontaktkarte landete beim automatischen Erkennen in den eigenen Identitätsangaben. Sie wird jetzt eine neue Person.
- Am schmalen Bildschirm (etwa 390 Pixel, Touch) fiel die Anwendung auf ungestaltetes HTML zurück, sobald das Menü über der
  Notfall-Ansicht geöffnet wurde. Das Menü lässt die Gestaltung jetzt stehen.
- Eine Aktualisierung ohne erreichbare Startseite (etwa bei Pro nach einem Neustart des Browsers) löschte die bisher gespeicherte
  Fassung der Anwendung; sie startete dann offline nicht mehr. Jetzt bleibt die bisherige Fassung erhalten.
- Das Abmelden bei der Pod-Brücke verlor das Verzeichnis der Ablagen; offene Ablagen ließen sich danach nicht mehr zurücknehmen.
  Jetzt liegt eine Kopie des Verzeichnisses im eigenen Pod.

## [v1.0.956] – 2026-10-28

### Hinzugefügt
- Jeder Empfängerkreis zeigt unter der letzten Ausgabe bis zu fünf frühere, eingeklappt, je mit Zeitpunkt, Zahl der
  Angaben und Art (Datei oder QR-Code). Was ausgegeben wurde und an wen, hält er nicht fest. Der Verlauf bleibt auf dem
  Gerät.
- Pro zeigt unter dem Hinweis eines Felds „Vorschrift: …“, wenn eine unabhängige Quellenprüfung die Vorschrift für
  dieses Feld bestätigt hat. Felder ohne geprüfte Vorschrift zeigen keine.

## [v1.0.955] – 2026-10-27

### Hinzugefügt
- Mit „Im Pod ablegen“ geht eine Datei statt auf das Gerät in den eigenen Solid-Pod: bei „Sicher weitergeben“ und „Link
  senden“, bei der Datei für eine Person unter „Personen, die etwas sehen dürfen“ und als Sicherungskopie in den
  Einstellungen. Die Anwendung baut dafür selbst keine Verbindung auf; sie öffnet die Brücke unter pod.vivodepot.de als
  eigenes Fenster und reicht ihr die schon verschlüsselte Datei. Die Brücke zeigt, für wen die Datei lesbar wird, und legt
  erst nach einem Klick ab.

### Behoben
- Die Hilfe „Was Vivodepot nicht sieht“ sagte, die Netzadresse werde höchstens sieben Tage gespeichert. Für „Link senden“
  und „Sicher weitergeben“ sagt sie jetzt: Der Server sieht sie wie bei jedem Seitenaufruf; beim Hochladen wird sie nur als
  Prüfwert gespeichert und mit der ersten Bereinigung nach 25 Stunden gelöscht, beim Abruf nicht gespeichert; in den
  Zugriffsprotokollen des Anbieters steht sie anonymisiert, bis zu acht Wochen.

### Sicherheit
- VD-SEC-031 (hoch): Behoben in v955.
  Fehler: Seit v952 hält eine enge Auswahl unter „Personen, die etwas sehen dürfen“ ein als sensibel markiertes
  Dokument zurück, auch wenn eine Angabe darauf verweist (VD-SEC-029). Ein Gesundheitsdokument, das mit einer Fassung vor
  v843 geprüft eingelesen wurde (Laborbefund, Entlassbrief oder Patientenkurzakte), trug diese Markierung nicht. Hatte die
  Person genau ein solches Dokument als Profilfoto (oder in einem Verweisfeld aus dem Modul einer Einrichtung) gewählt
  und mit v952 für eine Person mit einer engen Auswahl, die dieses Feld enthält, eine Datei oder einen QR-Code erzeugt
  oder ihr Fach gespeichert, ging das Dokument mit: in die Datei, wenn es sehr klein war, in den QR-Code, und in das Fach
  der Person in Ihrer Depot-Datei. Alle drei Bedingungen mussten zusammenkommen. Ein QR-Code fasst höchstens 1800 Zeichen; ein Befund passt praktisch nie hinein.
  Behebung: Beim Öffnen markiert die Anwendung ein so eingelesenes Gesundheitsdokument als sensibel; es geht nur
  noch mit dem Baustein „Im Todesfall (Erbe und Behörden)“ mit. Ein selbst abgelegtes Dokument behält die Wahl der Person.
  Betroffen: v952.
  Abhilfe: auf v955 aktualisieren, die Depot-Datei öffnen und eine Sicherungskopie erstellen; damit entsteht das
  Fach neu. Wer mit v952 für eine solche Person eine Datei oder einen QR-Code erzeugt hat, erzeugt sie mit v955 neu.
  Ältere Kopien der Depot-Datei und schon weitergegebene Dateien durch die neuen ersetzen; was schon weitergegeben ist,
  lässt sich nicht zurückholen.

## [v1.0.952] – 2026-10-25

### Hinzugefügt
- Neben einer Angabe, die aus einem geprüften Zertifikat einer Einrichtung eingelesen wurde, steht jetzt der Name der
  Einrichtung: „eingelesen · bestätigt von <Name>“. Der Name kommt aus dem geprüften Zertifikat, nicht aus den Angaben.
- Pod-Brücke, Stufe 1 (U2-ADR-512): eine eigene Seite `pod/bruecke.html` legt Dateien, die Vivodepot verschlüsselt gespeichert
  hat, in einem Solid-Pod ab und holt sie wieder, für eine Stelle (nur deren WebID), als Freigabe-Link oder als eigene
  Sicherung. Anmeldung mit Solid-OIDC und DPoP ohne Erneuerungs-Token; die Person bestätigt den Speicher vor dem ersten
  Schreiben; bei einer Freigabe an eine Stelle liegt ein Access Grant nach dem LWS-Entwurf daneben. Die Anwendung selbst baut
  weiter keine Verbindung auf.
- Die Suche findet jetzt auch Bereiche und Abschnitte.
- In einzeiligen Feldern eines Dialogs und im Passwortfeld beim Öffnen, auch beim Öffnen mit Code, löst die
  Eingabetaste die Hauptaktion aus.
- Beim Herausgeben stehen höchstens vier Anlässe offen, die mit den meisten eigenen Angaben zuerst; die übrigen stehen
  hinter „Weitere Anlässe“.
- Ein eingelesener EU-Laborbefund lässt sich in „Meine Dokumente“ zusätzlich als EU-Labordokument der Person ausgeben.
  Befund und Messwerte bleiben unverändert, das Original hängt unverändert an.
- Beim Einlesen einer Vorlage zeigt die Anwendung ihre Lizenz mit Kennung und Rechteinhaber, wenn sie eine bekannte
  Lizenz angibt; sonst steht dort, dass die Lizenz nicht erkannt ist.
- Eine Einrichtung kann über ihr signiertes Branding-Modul ein eigenes Erscheinungsprofil mitbringen und „powered
  by“ in der Zeile der Anwendung abschalten, nie auf Ausgaben.

### Behoben
- Nimmt man eine Angabe oder ein Unterfeld zurück, geht sie jetzt auch über die Angehörigen-Blätter, die Notfallkarte
  samt den Kontakten in ihrem QR-Code und unter „Personen, die etwas sehen dürfen“ über die Bausteine „Im Notfall
  (Krankenhaus)“, „Bei Pflege (Heimaufnahme)“ und „Für die Bestattung“ nicht mehr hinaus. Über die Oberfläche lässt sich
  eine solche Rücknahme weiterhin nicht dauerhaft setzen; sie kann nur aus einer Datei stammen, die sie schon trägt
  (siehe den Hinweis zu VD-SEC-026 unter v1.0.943).
- Fragte eine Stelle nach den Feldern ihrer eigenen Vorlage und hatte diese Vorlage keinen Wortlaut, kam keine Angabe
  zurück. Das ist behoben.
- Barrierefreiheit: Hinweise und Fehlermeldungen eines Felds sind dem Feld zugeordnet, Kern und Lese-App haben einen
  Sprunglink zum Inhalt. Ein ungültiger Wert bleibt markiert im Feld stehen und wird nicht gespeichert.
- Die Hilfe sagte, die Anwendung schicke nichts an uns. Mit „Link senden“ und „Sicher weitergeben“ lädt man aber selbst eine
  verschlüsselte Datei auf unsere Ablage. Die Hilfe nennt jetzt beide Wege, was die Ablage sieht und wann sie löscht.

### Geändert
- Ein Sprachmodul darf bis 1 MiB groß sein.
- Nachbau: Aus dem öffentlichen Quelltext lässt sich der Kern nachrechnen (SECURITY.md, Abschnitt 8). Die Produkte lassen sich
  seit v1.0.933 nicht mehr byte-gleich nachbauen, weil Vivodepots eigene Vorlagen nicht im öffentlichen Repository liegen. Die
  Angabe im Eintrag zu v1.0.843 gilt nur bis v1.0.931.
- SECURITY.md nennt als Konformitätsweg nach dem Cyber Resilience Act jetzt Modul A mit harmonisierten Normen, andernfalls eine
  notifizierte Stelle; Klasse I ist der Maßstab, die rechtliche Einstufung ist davon getrennt.

### Sicherheit
- VD-SEC-029 (hoch): Behoben in v952.
  Fehler: Unter „Personen, die etwas sehen dürfen“ kann man für eine Person Bereiche markieren oder Bausteine
  wählen. Als sensibel markierte Dokumente aus „Meine Dokumente“ gehen dabei nur mit dem Baustein „Im Todesfall (Erbe und
  Behörden)“ mit, der mitgibt, was im Depot steht. Verwies eine Angabe, die die Person sehen darf, auf ein solches
  Dokument, etwa das Profilfoto, ging das Dokument trotzdem mit, in die Datei und den QR-Code für diese Person und in ihr
  Fach in Ihrer Depot-Datei.
  Behebung: Ein sensibel markiertes Dokument geht nur noch mit dem Baustein „Im Todesfall (Erbe und Behörden)“ mit.
  Der Verweis bleibt stehen und zeigt beim Empfänger „nicht hinterlegt“.
  Betroffen: Datei und QR-Code v797 bis v943, das Fach in v943 (zum Fach in früheren Fassungen siehe VD-SEC-027).
  Abhilfe: auf v952 aktualisieren und eine Sicherungskopie erstellen; damit entsteht das Fach neu. Wer für eine
  solche Person eine Datei oder einen QR-Code erzeugt hat, erzeugt sie mit v952 neu. Ältere Kopien der Depot-Datei und
  schon weitergegebene Dateien durch die neuen ersetzen; was schon weitergegeben ist, lässt sich nicht zurückholen.

## [v1.0.943] – 2026-10-21

### Hinzugefügt
- Die Antwort an eine Stelle und der Auszug zu einem Anlass lassen sich jetzt auch als Link weitergeben. Nach „Antworten“ und nach
  „Herausgeben“ steht die Wahl „Herunterladen“ oder „Link senden“. Der Link lässt sich kopieren oder als QR-Code zeigen; die Stelle
  holt die Datei über share.vivodepot.de ab, der Schlüssel steht nur im Link. Eine Antwort geht nur signiert über einen Link.
- Wer eine Anfrage einer Stelle öffnet und noch kein Depot hat, sieht zuerst, wer bittet (bei einer nicht geprüften Anfrage mit
  dem Hinweis „Nicht geprüft“), wozu und um welche Angaben, und erst danach den Satz zum eigenen Passwort. Beim Anlegen auf diesem
  Weg bietet die Anwendung den Wiederherstellungs-Code noch nicht an. Nach dem Herunterladen der Antwort bietet der
  Abschlussbildschirm „Depot absichern“ an; ist danach noch kein Code eingerichtet, kommt das Angebot beim nächsten Öffnen einmal
  wieder.
- Wird die Antwort auf eine Anfrage als Datei heruntergeladen, zeigt danach ein Abschlussbildschirm, wohin die Datei geht, dass
  sie dort noch nicht angekommen ist und wo die Angaben im Depot liegen. Im Fenster für das Einmalpasswort steht jetzt, dass die
  Stelle dieses Passwort getrennt gegeben hat und dass es nicht das Depot-Passwort ist.

### Behoben
- Die Lese-App öffnet jetzt das Fach eines Empfängerkreises in der Datei der Inhaberin. Bisher ging eine solche Datei in der
  Lese-App nur mit dem Passwort der Inhaberin auf, nicht mit dem Passwort der Vertretung. Ein abgelaufenes Fach nennt sie mit
  eigenem Satz statt als falsches Passwort. Die Lese-App liest die Datei dabei mit demselben Leser wie die Anwendung.
- Auf schmalen Telefonen brechen die Knöpfe eines Dialogs jetzt in eine zweite Zeile um, statt am Rand abgeschnitten zu werden.
- Eine Pro-Datei ohne Beschreibung ihrer Bereiche, etwa ein Ausschnitt von vor v937 oder eine Übergabe per QR-Code, zeigt ihre
  Pro-Bereiche jetzt auch in der Lese-App, und Vivodepot Privat und Pro benennen die Bereiche eines Berufsmoduls, wenn die Datei dort
  Angaben trägt.

### Geändert
- Eine Antwort-Datei über 16 MiB erkennen die Anwendung, die Lese-App und das Studio nicht mehr als Antwort. Das Studio liest sie
  unter „Eingegangene Antworten öffnen“ gar nicht erst ein und meldet „Die Datei ist zu groß für eine Antwort und wird nicht
  geöffnet.“

### Sicherheit
- VD-SEC-026 (hoch): Behoben in v937, Hinweis mit v943.
  Fehler: Trug ein Depot die Entscheidung, ein einzelnes Unterfeld einer Liste zurückzuhalten, galt sie in
  einigen Ausgaben nicht, etwa für das Jahr einer Operation, die Frist oder die bevollmächtigten Personen einer
  Vorsorgevollmacht in den Gesundheitsdaten als maschinenlesbare Datei (medizinischer Export) oder für die Art eines
  Kontos in einem Situationsblatt. Bei einem Vorsorge-Instrument mit ebenfalls zurückgehaltener Art galt dasselbe für
  einen Bereich, den man für eine Person unter „Personen, die etwas sehen dürfen“ markiert hat. Die Angabe ging dann
  mit hinaus. Über die Oberfläche ließ sich eine solche Entscheidung in diesen Fassungen nicht dauerhaft setzen; sie
  konnte nur aus einer Datei stammen, die sie schon trug.
  Behebung: Diese Ausgaben prüfen die Entscheidung am einzelnen Unterfeld. Die Notfallkarte, die
  Angehörigen-Blätter und unter „Personen, die etwas sehen dürfen“ die Bausteine „Im Notfall (Krankenhaus)“, „Bei Pflege
  (Heimaufnahme)“ und „Für die Bestattung“ wenden eine solche Entscheidung noch nicht an; das wird gesondert entschieden.
  Der Baustein „Im Todesfall (Erbe und Behörden)“ gibt mit, was im Depot steht; ausnehmen lassen sich dort nur ganze
  Angaben.
  Betroffen: Situationsblätter und medizinischer Export v670 bis v933, der Vorsorge-Abschnitt im medizinischen Export
  v857 bis v933, Datei und QR-Code für einen markierten Bereich v922 bis v933 (zum Fach siehe VD-SEC-027), der Vollexport
  als JSON in v670 und v718.
  Abhilfe: auf v943 aktualisieren. Wer eine Depot-Datei oder einen Gesamtexport mit einer solchen Entscheidung
  geöffnet oder eingelesen und daraus eine der genannten Ausgaben erzeugt hat, erzeugt sie mit v943 neu. Eine schon
  weitergegebene Ausgabe bleibt, wie sie ist; wer sie bekommen hat, sollte sie durch die neue ersetzen. Den Vollexport
  als JSON bietet die Anwendung seit v787 nicht mehr an; eine solche Datei aus v670 oder v718 nicht weitergeben.
- VD-SEC-027 (hoch): Behoben in v922 und v943, je Fall unten.
  Fehler: Unter „Personen, die etwas sehen dürfen“ kann man für eine Person Bereiche markieren, die sie sehen darf.
  Dafür enthält Ihre Depot-Datei ein Fach für diese Person, und es lassen sich eine Datei und ein QR-Code für sie erzeugen.
  Drei Fälle:
  (1) Fach, Datei und QR-Code enthielten auch die Felder der markierten Bereiche, die als sensibel gelten, etwa die
  meisten Angaben im Bereich Gesundheit. Betroffen: v787 bis v920. Behoben in v922. Der Eintrag zu v922 nannte v917 bis
  v920; das war zu eng.
  (2) Ab v922 hielten Datei und QR-Code diese Felder zurück. Das Fach enthielt bei Listen aber weiter Angaben, die
  zurückgehalten werden, etwa die IBAN in einer Kontenliste. Betroffen: das Fach v922 bis v937. Behoben in v943.
  (3) Das Fach einer Person, für die Sie eines eingerichtet haben, enthielt alle Ihre Angaben zu Lebenslagen, auch wenn
  diese Person sie nicht sehen sollte. Bei den Bausteinen „Bei Pflege (Heimaufnahme)“ und „Für die Bestattung“ und bei
  einem markierten Bereich nannte es außerdem, welche Bereiche Ihr Depot angelegt hat (nur die Namen, keine Angaben daraus). Bei einem markierten Bereich
  enthielt es auch alle Einträge unter „Menschen, die mir wichtig sind“ (im Bereich „Meine Menschen“). Verwies eine
  Angabe eines markierten Bereichs auf ein Dokument, etwa das Profilfoto, enthielt das Fach außerdem alle Ihre Dokumente
  unter „Meine Dokumente“. Betroffen: die Angaben zu Lebenslagen v670 bis v937, die Namen der Bereiche v718 bis v937, die
  Einträge unter „Menschen, die mir wichtig sind“ v787 bis v937, die Dokumente unter „Meine Dokumente“ v797 bis v937.
  Behoben in v943.
  Behebung: Ein markierter Bereich gibt Felder, die als sensibel gelten, und zurückgehaltene Angaben in Listen nicht
  mehr mit, auch nicht im Fach. Ihre Angaben im Fach sind nur noch solche, die auch die Datei für diese Person enthält.
  Das Fach kann weniger enthalten: Weicht eine Angabe für diese Person vom Depot ab, etwa eine Liste mit einer
  zurückgehaltenen Angabe, fehlt sie im Fach vorerst ganz; in der Datei für diese Person steht die Liste ohne die
  zurückgehaltene Angabe. Das Fach in Ihrer Depot-Datei wird neu gebildet, wenn Sie mit v943 eine Sicherungskopie
  erstellen; Datei und QR-Code entstehen neu, wenn Sie sie wieder erzeugen.
  Abhilfe: Mit v943 eine Sicherungskopie erstellen und die Datei für diese Person neu erzeugen. Ältere Kopien
  Ihrer Depot-Datei und eine schon weitergegebene Datei bleiben, wie sie sind; ersetzen Sie sie durch die neuen.
- VD-SEC-028 (hoch): Behoben in v943.
  Fehler: Das PDF der Situationsblätter „Beim Notar oder bei der Bank“, „Einfach so — weil es Zeit
  wird“ und „Im Erbfall“ (Knopf „Als PDF“) enthielt bei den Konten auch die IBAN, obwohl sie ab Werk geschützt ist.
  Behebung: Das PDF dieser Blätter enthält die IBAN nicht mehr. Am Bildschirm zeigt das Blatt sie weiter, so wie
  der Bereich Finanzen selbst.
  Betroffen: v670 bis v937.
  Abhilfe: auf v943 aktualisieren. Ein solches PDF mit Konten, das mit einer dieser Fassungen erzeugt und
  weitergegeben wurde, trägt die IBAN; erzeugen Sie es mit v943 neu und ersetzen Sie das weitergegebene.
- VD-SEC-030 (mittel): Behoben in v943.
  Fehler: Die Sicherheitsregeln der Seite (Content Security Policy) erlaubten jeden Programmcode, der direkt in
  der Seite steht, ohne Prüfsumme, auch solchen, der erst nachträglich hineingelangt. Wäre fremdes HTML in die Seite
  gelangt, etwa ein Bild mit einem Fehler-Handler, hätte dessen Programmcode laufen und angezeigte Angaben hinaustragen
  können, indem er die Seite eine fremde Adresse aufrufen ließ; die Sperre für Netzverbindungen galt für einen solchen
  Aufruf nicht. Solche Wege, fremdes HTML in die Seite zu bringen, gab es bis v927; sie sind als VD-SEC-006, -007 und
  -016 bis -018 behoben. Für v928 bis v937 kennen wir keinen.
  Behebung: Programmcode in der Seite läuft nur mit hinterlegter Prüfsumme; ein Fehler-Handler in eingesetztem
  HTML läuft gar nicht. In Browsern, die Trusted Types unterstützen, lehnt eine Vertrauensregel HTML mit ausführbarem
  Anteil zusätzlich schon beim Einsetzen ab.
  Betroffen: die Anwendung in den ausgelieferten Fassungen seit mindestens v670, die Lese-App und das Studio für
  Einrichtungen seit mindestens v792, jeweils bis v937.
  Abhilfe: auf v943 aktualisieren. Lese-App und Studio liefern wir unter register.vivodepot.de selbst neu aus.

## [v1.0.937] – 2026-10-20

### Behoben
- Gab jemand ein Listenfeld für eine Antwort auf eine Anfrage, einen Anlass oder eine Zusammenstellung frei, fehlten in der
  Ausgabe die Unterfelder der Liste, die von sich aus besonders geschützt sind, ohne dass es irgendwo zu sehen war. Jetzt gilt die
  Freigabe des Felds auch für seine Unterfelder. Bleiben Unterfelder einer mitgehenden Liste zurück, nennt die Übersicht sie unter
  „Nicht mitgeschickt“ mit Namen.
- Vivodepot Pro mit einem Berufsmodul: Ein Ausschnitt für eine vertretende Person, über ein Fach oder als eigene Datei, nahm nur
  die Angaben mit, nicht die Beschreibung der Bereiche des Berufsmoduls. Vivodepot Privat zeigte diese Bereiche deshalb nicht, und
  die Lese-App zeigte aus einer solchen Datei keinen Pro-Bereich. Jetzt trägt der Ausschnitt die Beschreibung der Bereiche mit, aus
  denen er Angaben enthält.
- Der „Identitätsnachweis (maschinenlesbar)“ trug in der Anschrift fest das Land Deutschland, auch wenn niemand ein Land eingetragen
  hatte. Das Depot führt kein Land der Anschrift; die Angabe fällt jetzt weg.
- In PDFs der Anwendung trugen die eingebetteten Schriften eine falsche Angabe zu ihrer Zeichensammlung. PDF-Programme, die auf
  poppler aufbauen, meldeten dazu einen Fehler. Die Angabe stimmt jetzt.

### Hinzugefügt
- Studio: Im Assistenten für eine Anfrage gibt es unter „Wie die Antwort zu Ihnen kommt“ den Weg „Mit dem Zertifikat Ihrer Stelle:
  ohne Passwort für die Person“. Man lädt die Schlüsseldatei der Stelle und das Zertifikat, das Vivodepot dazu ausgestellt hat, und
  wählt „Laden und prüfen“. Das Studio prüft das Zertifikat sofort und übernimmt es nur, wenn es gültig ist und zur geladenen
  Schlüsseldatei gehört. Dann wird die Anfrage signiert, beim Veröffentlichen entsteht eine eigene Schlüsseldatei für diese Anfrage,
  und die Person antwortet ohne Passwort. Mit „Antworten öffnen“ öffnet man die Antworten mit dieser Schlüsseldatei. Ohne Zertifikat
  oder mit einem abgelaufenen oder widerrufenen bleibt es beim Einmalpasswort wie bisher.

### Geändert
- Jedes PDF der Anwendung nennt jetzt die Software, mit der sie entstanden ist: Der Fuß der PDFs, das Dokument-PDF, das PDF eines Widerrufs,
  die „Notfallkarte“ und das Deckblatt des Gesamt-PDF tragen „Erstellt mit der Software Vivodepot“, das Deckblatt dahinter die
  „Fassung“. Unten in der Anwendung steht „Bereitgestellt mit Vivodepot“. Beides gilt auch unter einer Partnermarke: Genannt wird
  dann die Software, nicht der Partner.

## [v1.0.933] – 2026-10-19

### Behoben
- Ein Passwort mit Umlaut oder ß öffnet die Depot-Datei jetzt in der Anwendung und in der Lese-App, gleich in welcher
  Zeichenform es ankommt. Bisher konnte ein Passwort, das etwa beim Einfügen mit zerlegtem Umlaut ankam, die Datei in der
  Anwendung öffnen und in der Lese-App nicht. Dasselbe gilt für Sub-Depots und für das Einmalpasswort einer Antwort, auch im Studio.
- In der Lese-App wirkten Erweiterungen, die eine geöffnete Datei mitbrachte, ohne dass jemand sie gewählt hatte, etwa Texte,
  Bereiche oder eine Marke. Jetzt wirkt eine solche Erweiterung dort nur, wenn sie ab Werk ist oder einen nachgeprüften Beleg trägt.
  Unter der Herkunftsangabe steht dann „Diese Datei bringt Erweiterungen mit, die hier nicht angewandt werden:“ mit Name und Wirkung
  jeder solchen Erweiterung. Ein Bereich, den nur eine solche Erweiterung beschreibt, steht neutral in der Ansicht, je Feld mit
  Kennung und Inhalt; keine Angabe geht verloren.
- Die Texte zum Speichern widersprachen sich: An einer Stelle hieß es, ein Feld speichere sich von selbst, an einer anderen, die
  Eingaben seien erst nach dem Sichern gesichert, und eine Fehlermeldung nannte einen Knopf, den es nicht gibt. Jetzt sagt jede
  Stelle dasselbe, passend dazu, ob dieser Browser selbst auf dem Gerät speichert oder nur die Datei bleibt, und die Fehlermeldung
  nennt „Jetzt als Datei sichern“. Der Knopf „Sicherungskopie erstellen“ steht unter Einstellungen → „Sichern & Wiederherstellen“
  jetzt in beiden Fällen, nicht nur, wenn der Browser selbst speichert.
- Der amtliche Titel eines Codes brach nicht um. Auf einem schmalen Bildschirm wurde ein Bereich mit langem amtlichem Titel
  dadurch breiter als der Bildschirm und ließ sich seitlich verschieben. Der Titel bricht jetzt um. In einer Vorführung steht
  die Notiz nach einem Wechsel der Seite wieder an der Ansicht, statt mit der Zwischenkarte zu verschwinden.

### Sicherheit
- VD-SEC-024 (hoch): Behoben in v933.
  Fehler: Ein Fach verschließt die Angaben, die ein Empfängerkreis öffnen darf. Für die übrigen Angaben legt die
  Depot-Datei Platzhalter an, damit von außen nicht zu sehen ist, was zu einem Fach gehört. Diese Platzhalter waren ein Byte
  länger als die echten Schlüsselumschläge. Wer eine Depot-Datei mit eingerichtetem Fach ohne Passwort untersuchte, konnte
  daran ablesen, wie viele Angaben ein Fach öffnet und welche verschlüsselten Teile dazugehören. Inhalte, Feldnamen und die
  Namen der Kreise blieben verschlossen.
  Behebung: Platzhalter und echte Schlüsselumschläge sind gleich lang, und die Anwendung speichert nicht, wenn sie es
  nicht sind.
  Betroffen: die ausgelieferten Fassungen v670 bis v931, Depot-Dateien mit mindestens einem eingerichteten Fach, auch
  Teil-Depots mit eigenem Fach und deren Exporte; nicht der Ausschnitt für einen Empfänger.
  Abhilfe: auf v933 aktualisieren und die Depot-Datei einmal speichern; ein Teil-Depot mit eigenem Fach dazu einmal
  mit seinem eigenen Passwort öffnen und speichern; über ein Fach geöffnet, wird es nicht neu geschrieben. Kopien, die vorher gespeichert oder weitergegeben wurden, bleiben, wie sie sind, und zeigen weiter,
  welche Einheiten zu einem Fach gehören.
- VD-SEC-025 (mittel): Behoben in v933.
  Fehler: Der verschlüsselte Teil eines Fachs wird auf eine einheitliche Länge aufgefüllt. Gemessen wurde in Zeichen,
  verschlüsselt in Bytes. Trug der Name eines Empfängerkreises einen Umlaut oder ein anderes Zeichen außerhalb von ASCII,
  wurde der verschlüsselte Teil seines Fachs länger als die anderen. Ohne Passwort war daran zu erkennen, dass der Name solche
  Zeichen trägt, und grob wie viele; den Namen selbst nicht.
  Behebung: Aufgefüllt wird in Bytes; die verschlüsselten Teile aller Fächer einer Datei sind gleich lang, und die
  Anwendung speichert nicht, wenn sie es nicht sind.
  Betroffen: die ausgelieferten Fassungen v670 bis v931, Fächer mit einem solchen Kreisnamen.
  Abhilfe: wie bei VD-SEC-024.
- VD-SEC-023 (hoch): Behoben, Hinweis nachgetragen mit v933.
  Fehler: Öffnete ein Produkt eine Datei mit Bereichen, die Vivodepot nicht ausgeliefert hat (etwa aus einem anderen
  Produkt), behandelten Anwendung und
  Lese-App jeden dieser Bereiche wie einen von Vivodepot ausgelieferten, mit allen Eigenschaften und ohne Spur in der
  Herkunftsangabe. Ein Feld eines solchen Bereichs konnte so einen Termin in die Prüftermine des Depots setzen.
  Behebung: Alle Bereiche werden weiter gezeigt. Als ausgeliefert gilt eine Beschreibung nur nach ihrem Inhalt; sonst
  behält sie nur, was anzeigt, Eingaben annimmt oder einschränkt, und steht in der Herkunft als Erweiterung ohne geprüfte
  Herkunft.
  Betroffen: die vor v927 ausgelieferten Fassungen (zuletzt v923).
  Abhilfe: Ein PDF, das vor v927 aus einer solchen Datei erzeugt wurde, nennt diese Bereiche in der Herkunft nicht; es mit
  der aktuellen Fassung neu erzeugen.
- VD-SEC-010 (hoch): Behoben, Hinweis nachgetragen mit v933.
  Fehler: Die Lese-App zeigte die Vorlage eines Anbieters, der widerrufen und zugleich abgelaufen war, als „abgelaufen“
  und nicht als widerrufen. Ausgelöst werden konnte das nicht, denn bis heute wurde kein Widerruf ausgeliefert.
  Behebung: Die Lese-App prüft den Widerruf vor dem Ablauf, wie die Anwendung. Eine nicht leere Widerrufsliste geht nur
  mit grüner Prüfung dieses Falls in eine Auslieferung.
  Betroffen: die Lese-App in den vor v917 ausgelieferten Fassungen (zuletzt v857).
  Abhilfe: nichts; seit v917 gilt die Korrektur.
- VD-SEC-013 (hoch): Behoben, Hinweis nachgetragen mit v933.
  Fehler: Las jemand eine fremde Sicherung (JSON) vollständig in das eigene Depot ein, kamen die Schlüssel der Fächer aus
  der fremden Datei mit. Danach verschloss das eigene Depot Angaben eines Fachs unter einem Schlüssel, den der Ersteller dieser
  Sicherung kennen konnte.
  Behebung: Ein Import bringt kein Fach-Material mehr mit. Der Empfängerkreis kommt mit, das Fach nicht; die Anwendung
  sagt beim Einlesen, dass es neu einzurichten ist.
  Betroffen: die vor v918 ausgelieferten Fassungen mit Fächern (zuletzt v917).
  Abhilfe: Wer mit einer Fassung bis v917 eine fremde Sicherung vollständig eingelesen hat, muss selbst handeln, denn die
  Anwendung erkennt ein so übernommenes Fach nicht: das Fach entfernen, speichern und neu einrichten. Ältere Kopien der Datei
  bleiben unter dem alten Schlüssel lesbar.

### Hinzugefügt
- Eine Antwort an eine Stelle wird jetzt signiert. Lese-App und Studio zeigen beim Öffnen „Unverändert seit dem Signieren“ und
  den Schlüssel, mit dem signiert wurde. Kann der Browser nicht signieren, geht die Antwort trotzdem verschlüsselt hinaus; die
  Anwendung sagt das vorher, und Lese-App und Studio zeigen „Diese Antwort ist nicht signiert (Browser ohne Ed25519).“ Eine
  unsignierte Antwort aus einer früheren Fassung trägt den Satz „Diese Antwort ist nicht signiert. Die Fassung, mit der sie
  erstellt wurde, signiert noch keine Antworten.“
- Bevor die Anwendung eine Antwort mit einem Einmalpasswort unter 16 Zeichen verschlüsselt, erscheint der Hinweis „Kurzes
  Passwort“: Ein kurzes Passwort lässt sich leichter erraten, und man kann die anfragende Stelle um ein längeres bitten. Mit
  „Trotzdem verschlüsseln“ geht es weiter, mit „Abbrechen“ zurück zur Eingabe.

### Geändert
- Für eine Datei oder einen QR-Code für eine Person („Datei für diese Person erzeugen“, „QR-Code für diese Person erzeugen“) und
  für das Passwort einer Schlüsseldatei („Passwort (mindestens 12 Zeichen)“ im Studio, ebenso in den übrigen Werkzeugen, die
  Schlüsseldateien schreiben) gelten jetzt mindestens 12 statt 8 Zeichen.
  Dateien mit kürzerem Passwort aus früheren Fassungen öffnen weiter. Enthält ein Passwort Umlaute, ß oder €, rät die Stärkeanzeige,
  sie besser wegzulassen, weil Tastatur und Zeichenkodierung auf einem anderen Gerät manchmal anders sind.
- Studio: Nach „Sicherung speichern“ entsteht mit „Antragsdatei erstellen“ die Datei, die mit dem Antragsformular an Vivodepot
  geht. Sie enthält den öffentlichen Schlüssel und einen Nachweis, dass man den privaten Schlüssel besitzt; dafür trägt man die
  „Antragsnummer (steht im Antragsformular von Vivodepot)“ ein. Die einzelne Datei mit dem öffentlichen Schlüssel entfällt.
  Für das Angehörigen-Blatt braucht es die Antragsdatei nicht.
- Eine Erweiterung für das Erscheinungsbild ohne Signatur kann die Schrift nicht mehr beliebig klein setzen: Es gelten dieselben
  Untergrenzen wie für ein Erscheinungsbild, 10 px je Schriftrolle und 14 px für den Fließtext. Ein kleinerer Wert wird verworfen.
- Im öffentlichen Feldregister tragen 114 Kennungen eine Entsprechung zu den SEMIC Core Vocabularies der EU (exakt, nah oder
  weiter gefasst); die Grade sind die Auslegung von Vivodepot.

## [v1.0.931] – 2026-10-17

### Behoben
- Eine abgelegte App, die mit einem Zusatz in der Adresse startet, öffnet nach einem Update wieder aus dem Speicher des Geräts,
  statt die Anwendung erneut aus dem Netz zu holen.
- Eine Meldung, die bei offenem Dialog erscheint, etwa ein Fehler beim Export, lag unter dem Weichzeichner und war verschwommen.
  Sie liegt jetzt über dem Dialog, in jedem Erscheinungsbild und ebenso bei Bannern; bei offenem Dialog steht sie am oberen Rand,
  damit sie seine Knöpfe nicht verdeckt.

### Sicherheit
- VD-SEC-009 (hoch): Behoben in v931.
  Fehler: Vivodepot lässt sich um Erweiterungen ergänzen, das sind Zusatzmodule etwa für Sprache, Rechtsraum oder
  Vorlagen. In Fassungen vor v917 konnte eine Erweiterung ohne Signatur Texte der Anwendung austauschen, auch amtliche Wortlaute
  und die Haftungshinweise in der Anwendung und auf jedem PDF. Sie kam über die Einstellungen oder in einer fremden Depot-Datei,
  die man mit ihrem Passwort öffnete. Angezeigt wurde nur, dass eine ungeprüfte Erweiterung aktiv ist.
  Behebung: Von v917 bis v930 waren solche Erweiterungen gesperrt. Seit v931 wirkt eine Erweiterung, die beim Öffnen einer
  Depot-Datei mitkommt oder in den Einstellungen eingelesen wird, erst, wenn man sie wählt, und die Anwendung sagt dabei, was sie
  ändert. Amtliche Wortlaute und Haftungshinweise kann eine Erweiterung ohne Signatur auch dann nicht ersetzen.
  Betroffen: die vor v917 ausgelieferten Fassungen (zuletzt v857).
  Abhilfe: auf v931 aktualisieren und keine Erweiterung aus einer Datei wählen, die man nicht selbst angelegt hat.

### Hinzugefügt
- Ein QR-Code, der auf eine Webadresse führt, nennt die Adresse lesbar darunter: im Fenster „QR-Code für diese Person“ Host und
  Pfad, ohne den Teil mit dem Inhalt. Studio: unter dem QR-Code einer Anfrage steht ihre kurze Adresse, und „QR-Code mit Adresse
  herunterladen“ liefert ein Bild zum Aushängen, auf dem die Adresse mitgedruckt ist.
- Bevor eine Datei aus „Meine Dokumente“ hinausgeht, prüft die Anwendung sie auf aktive Inhalte, etwa ein Skript, eine Aktion, die
  die Datei von sich aus auslöst, ein Formular, das Daten senden oder laden kann, oder einen Inhalt, der nicht zum Dateityp passt.
  Bei einer Datei Dritter nennt die Vorschau den Fund; „Original herunterladen“, „Mit Verwahrungsnachweis herunterladen“ und
  „Sicher weitergeben“ fragen dann vorher „Möchten Sie die Datei so weitergeben?“. Die Datei bleibt unverändert. Ein PDF, das die
  Anwendung selbst erstellt, wird bei einem solchen Fund nicht ausgegeben, und eine Meldung nennt den Grund.

### Geändert
- Studio: Der Dialog hinter „Fertigstellen und einreichen“ heißt „Einreichen“ und führt in drei Schritten mit je einem Hauptknopf:
  „Wer reicht ein?“, „Sicherung speichern“, „Einreichung speichern“, danach „E-Mail vorbereiten“. „Sicherung speichern“ erzeugt
  das Schlüsselpaar und öffnet die Sicherung vor dem Download einmal mit dem Passwort; gelingt das nicht, entsteht keine Datei.
  Danach steht „Sicherung geprüft, heruntergeladen“; „Ohne Prüfung weiter“ entfällt. Die Prüfergebnisse stehen in einer Zeile
  „✓ Geprüft (Aufbau, nicht der Inhalt) · Einzelheiten“. Weitere Wege stehen unter „Mehr“, etwa „Ich habe schon eine
  Schlüsseldatei“ und „Gespeicherte Sicherung prüfen“. Texte im Studio nennen Bedienelemente beim Namen statt mit „oben“
  oder „links“.
- Studio: Der Empfangsschlüssel entsteht für genau eine Anfrage, und die Schlüsseldatei gehört zu dieser Anfrage. Ihr Name endet
  weiter auf „.empfang.vdkey“ und nennt jetzt Vorgang und Datum der Anfrage. Ältere Schlüsseldateien öffnen Antworten wie bisher.
  Die Lese-App sagt beim Öffnen einer Antwort, an diesem Namen sei die passende Schlüsseldatei zu erkennen. Der Knopf
  „Empfangs-Schlüsselpaar erstellen“ entfällt; das Paar entsteht beim Erzeugen der Anfrage.

## [v1.0.930] – 2026-10-16

### Behoben
- In „Meine Dokumente“ blieb die Vorschau eines PDF immer leer. Jetzt nennt sie Dateiname und Größe; geöffnet wird die Datei über
  „Original herunterladen“.
- Hatte die Person über „Dieses Depot ansehen“ ein Sub-Depot betreten, brachen die Aktionen an den Karten unter „Sub-Depots“ mit
  „Das hat nicht geklappt“ ab, etwa „Als verschlüsselte Datei übergeben“, das Entfernen aus der Verwaltung und „Wieder in die
  Verwaltung aufnehmen“. Sie wirken jetzt auch dort.
- Im betretenen Sub-Depot ließ sich ein weiteres Depot anlegen oder einhängen; es erschien danach in keiner Liste und ließ sich
  nicht exportieren. Dort stehen „Neues Depot anlegen“ und „Depot einhängen“ nicht mehr, sondern der Hinweis, dass ein Depot für
  eine weitere Person im eigenen Depot angelegt wird.
- Studio: Ein Feld aus dem Register, das schon in der Vorlage steht, wird nicht noch einmal angelegt. Das Studio sagt „… ist schon
  in der Vorlage“ und zeigt das vorhandene Feld.

### Sicherheit
- VD-SEC-019 (hoch): Behoben in v930: Speicherte jemand die laufende Anwendung bei geöffnetem Depot mit „Seite speichern“ des
  Browsers, standen die gezeigten Angaben lesbar in der Datei, und geöffnet zeigte sie ohne Passwort ein offenes Depot. Seit v929
  führt eine solche Datei nichts aus und zeigt nur einen Hinweis; seit v930 stehen die Werte der Eingabefelder nicht mehr in ihrem
  Quelltext. Was die Anwendung als Text zeigt, steht weiter darin. Die Depot-Datei und ihre Verschlüsselung waren nicht betroffen.
  Gemessen in Chromium am serialisierten Stand der Seite und an der MHTML-Erfassung; der Speicherweg des Browser-Menüs, Safari und
  Firefox sind nicht gemessen. Betroffen: die ausgelieferten Fassungen bis v929 (das Öffnen ohne Passwort: bis v928); die
  Untergrenze ist nicht je Fassung geprüft.
  Abhilfe: auf v930 aktualisieren, mit „Seite speichern“ gesicherte Dateien löschen und zum Sichern „Sicherungskopie
  erstellen“ verwenden.

### Hinzugefügt
- Trägt eine Datei in „Meine Dokumente“ eine digitale Signatur ihres Ausstellers (ein PDF mit Signatur oder Gesundheitsdaten als
  maschinenlesbare Datei mit Signatur), sagt die Vorschau, dass diese Anwendung die Signatur nicht prüft und die Datei unverändert
  weitergibt. Unter „Prüfhinweis für die Stelle“ steht ein Text zum Markieren und Kopieren, der der empfangenden Stelle sagt,
  womit sie prüft; diesen Text gibt es auch bei Bildungsnachweisen (Europass, Open Badges).
- Studio: Ein neu gewähltes Feld aus dem Register kommt in seinen Bereich, in der Reihenfolge der Feldliste. Der Knopf „Nach
  Bereichen ordnen“ sortiert vorhandene Felder einmal so; eigene Felder stehen hinter den Registerfeldern ihres Bereichs.

### Geändert
- Die Hinweise zu Bildungsnachweisen (Europass, Open Badges) in „Meine Dokumente“ nennen, dass diese Anwendung das Siegel bzw.
  die Echtheit nicht prüft, und wo sich beides prüfen lässt: mit dem Europass-Viewer der Europäischen Kommission bzw. dem
  Open-Badges-3.0-Verifier von 1EdTech, beides externe Dienste.
- Die Lese-App kann Antworten lesen, die eine Signatur tragen: Sie zeigt dann, dass die Angaben seit dem Signieren unverändert
  sind, und den Schlüssel; eine Antwort, deren Signatur nicht passt, wird nicht angezeigt. Die Anwendung selbst signiert Antworten
  in dieser Fassung nicht.
- Studio: „Ausprobieren“ heißt „Vorschau“. Das Ergebnis einer Anfrage zeigt zuerst den Brief für die Person, dann das Passwort,
  dann den Link; jeder Speichern-Knopf sagt, für wen die Datei ist, und ein Satz nennt den Ordner „Downloads“. Beim Absenden
  steht, dass die Einreichungs-Datei angehängt wird, nicht die Schlüsseldatei.
- Studio: Wörter für Einrichtungen ohne Fachleute, etwa „Für IT-Fachleute“, „Ihr Aktenzeichen (freiwillig)“, „In welchem Land
  gilt das Recht, nach dem Sie fragen?“, „An welche E-Mail-Adresse soll die Person ihre Antwort schicken?“, „Alle Felder ansehen
  (Register)“ und „Technische Namen (Kennungen) zeigen“.

## [v1.0.929] – 2026-10-15

### Behoben
- Eine Modul-App, die ihre Sprache, ihr Erscheinungsbild und ihre Module als Begleitdatei mitbringt, startet nach dem ersten
  Besuch auch ohne Netz mit dieser Konfiguration. Bisher fehlte die Begleitdatei bis zu einem zweiten Besuch mit Netz.
- Hatte die Person ein Modul mit eigenen Situationen angedockt, brach beim Öffnen eines Depots und beim Wechsel der Sprache
  der Lauf ab, der alle Beschriftungen der Anwendung setzt. Danach konnten Beschriftungen in der falschen Sprache oder leer
  erscheinen, nicht nur die der angedockten Situationen. Der Lauf schreibt nicht mehr in eine angedockte Situation; ihr
  Titel folgt der Sprache wie bisher, ihre Blöcke werden beschriftet wie die einer eingebauten Situation.
- Safari am Mac galt als iPhone oder iPad; nach „Depot anlegen“ erschienen dort das Angebot „In der App anlegen“ und der Hinweis
  zum Home-Bildschirm.
- Scheiterte beim Sichern das Schreiben in die gewählte Datei, legte die Anwendung die Sicherung ohne Ansage als Download ab. Jetzt
  sagt sie, dass die Sicherung nicht in der gewählten Datei liegt.
- Eine Datei einer anderen Fassung der Verschlüsselung oder ein beschädigter Stand hießen beim Öffnen „Das Passwort stimmt nicht.“
  Jetzt nennt die Anwendung den Grund.
- Die Übersicht einer Anfrage beachtet bei sensiblen Angaben die Einstellung der Person.
- Studio am iPad: die Seite wird nicht mehr breiter als das Fenster, Bedienelemente sind bei Fingerbedienung mindestens 44 Pixel
  groß, und „Frage hinzufügen“ legt ein schon vorhandenes Standardfeld nicht noch einmal an.
- Studio: Beim Wechsel der Ansicht beginnt die neue Ansicht sofort oben, statt noch zu rollen.
- Studio: Ein Entwurf aus einer neueren Fassung oder mit ungültiger Fassungsangabe wird mit einer Meldung abgelehnt, statt still
  geöffnet zu werden.
- Studio: Der Import einer Tabelle erkennt Semikolon, Tabulator und senkrechten Strich als Trennzeichen, nicht nur das Komma. Ein
  offenes Anführungszeichen, eine fehlende Spalte „feldname“ und eine Datei ohne Felder werden mit Grund gemeldet; eine Zeile mit
  zu wenigen Zellen wird eingelesen.

### Sicherheit
- VD-SEC-020 (mittel): Behoben in v929: Der Schutz gegen das Einbetten in eine fremde Seite hing an einem Element, das eine mit
  „Seite speichern“ gesicherte Kopie nicht mehr trägt. Er verbirgt die Seite jetzt unabhängig davon. Betroffen: Kopien aus den
  ausgelieferten Fassungen seit v787 bis v928; die ausgelieferte Anwendung selbst nicht.
  Abhilfe: auf v929 aktualisieren und die bisher so gesicherten Kopien löschen; der Schutz gilt nur für Kopien, die ab
  v929 gesichert werden.
- VD-SEC-021 (hoch): Behoben in v929: Die Lese-App gab einem signierten Sprachmodul die Prüfer-Stufe allein nach dem Zertifikat
  der Prüfstelle, ohne deren Geltungsbereich (Modultyp, Sprache) und die Bindung an die Originalsätze zu prüfen. Ein solches
  Modul durfte dort Zusicherungssätze übersetzen, die Sätze, die eine empfangende Stelle über den Zustand eines Dokuments liest;
  im Kern galt dasselbe Modul als ungeprüft. Betroffen: die ausgelieferten Fassungen seit v843 bis v928.
  Abhilfe: auf v929 aktualisieren. Ab v929 prüft die Lese-App Geltung und Originalsätze wie der Kern; ein Sprachmodul
  einer Prüfstelle bekommt dort die Stufe erst, wenn es die Summen der Originalsätze der Lese-App für Deutsch und Englisch trägt.

### Hinzugefügt
- Wer die Anwendung im Browser oder als installierte App nutzt, findet in den Einstellungen unter „Über …“ den Eintrag
  „… als Datei erhalten“. Er liefert die Anwendung in der aktuellen Fassung als eine Datei zum Aufbewahren; das Depot ist darin
  nicht enthalten. Wer die Anwendung schon als Datei geöffnet hat, sieht den Eintrag nicht.

### Geändert
- Das Zeichen des xShare-Knopfs und das Teilen über einen SMART Health Link gelten für Gesundheitsdokumente. Nachweise aus
  anderen Bereichen, etwa Bildungsnachweise, tragen das Zeichen nicht mehr und werden nicht über einen SMART Health Link geteilt.
- Was das Einlesen eines Moduls, einer Vorlage, einer Anfrage oder einer Konfiguration nicht übernimmt, nennt die Anwendung mit
  Namen und Grund, und der Hinweis bleibt stehen, bis die Person ihn schließt. Eine Anfrage, Vorlage oder Datei aus einer neueren
  Fassung sagt, dass eine aktuelle Fassung der Anwendung sie liest.
- Studio: Beim Schlüssel steht je Datei nach dem Herunterladen „heruntergeladen“ statt „gesichert“. Neu ist der Abschnitt
  „Sicherung prüfen“: er öffnet die eben gespeicherte Schlüsseldatei mit ihrem Passwort und vergleicht sie mit dem Schlüsselpaar.
- Studio: Jede neue Vorlage nennt in ihrer signierten Nutzlast, dass sie eine Vorlage ist und in welcher Fassung ihres Formats sie
  steht. Bisher signierte Vorlagen bleiben gültig.
- Studio: Das Zeichen einer Anfrage steht als Vorschlag im Feld. Unter „Ausprobieren“ lassen sich bei einer Liste mit Unterfeldern
  Einträge anlegen und entfernen. Kennungen in der Feldliste sind eingeklappt und lassen sich einblenden. Die Beispiele reichen über
  Gesundheit hinaus (Verein, Kommune, Stadtbibliothek, Arbeitgeber). Ein Erscheinungsbild ohne Signatur nennt die Folge: es wird
  erst angewendet, wenn es signiert und von Vivodepot bestätigt ist.

## [v1.0.928] – 2026-10-13

### Sicherheit
- VD-SEC-016 (kritisch): Behoben in v928: Hatte eine Kachel der Startseite keine eigene Beschriftung, trug sie den Titel ihrer
  Situation, und dieser Titel wurde ohne Maskierung ins Markup gesetzt. Für Situationen, die ein Produkt ab Werk mitbringt, prüften
  weder die Anwendung noch die Zusammenstellung des Produkts den Titel auf reinen Text; eine solche Situation hätte Programmcode im
  Fenster der Anwendung ausführen können. Eine fremde Depot-Datei war kein Weg dazu. Betroffen: die ausgelieferten Fassungen seit
  v922 bis v927.
  Abhilfe: auf v928 aktualisieren. Ab v928 zeigt die Kachel den Titel als Text, und die
  Zusammenstellung nimmt Beschriftungen von Situationen und Assistenten nur als reinen Text an.
- VD-SEC-017 (kritisch): Behoben in v928: Aus der Kennung eines Logikmoduls entstand ein Attribut am Knopf seiner Karte, und die
  Kennung wurde nur auf ihre Länge geprüft. Ein Modul, das mit einem Produkt ausgeliefert oder mit einer Signatur versehen war,
  deren Kette gegen den eingebauten Anker prüft, hätte über seine Kennung Programmcode im Fenster der Anwendung ausführen können.
  Betroffen: die ausgelieferten Fassungen seit mindestens v670 bis v927.
  Abhilfe: auf v928 aktualisieren. Ab v928 hat die Kennung beim Einlass eine feste Form (Buchstaben,
  Ziffern, Bindestrich, Unterstrich), und die Karte entsteht nur mit einem Attributnamen in dieser Form.
- VD-SEC-018 (kritisch): Behoben in v928: Texte eines Sprachmoduls wurden beim Einlass auf reinen Text geprüft, die Platzhalter für
  die Marke und für eine andere Beschriftung aber erst danach eingesetzt, ohne erneute Prüfung. Ein Sprachmodul, das mit einem
  Produkt ausgeliefert oder mit geprüfter Kette signiert war, hätte so Programmcode im Fenster der Anwendung ausführen können.
  Betroffen: die ausgelieferten Fassungen seit v787 bis v927.
  Abhilfe: auf v928 aktualisieren. Ab v928 gilt die Prüfung für den Text nach dem Einsetzen.
- Werte in den Eingabemasken (Beispieltext und Optionswert aus der Beschreibung eines Bereichs oder einer Vorlage, Verweis auf
  eine Person oder Stelle aus der Datei) werden in Attributen vollständig maskiert, bisher nur am Anführungszeichen.

### Hinweis
- Von den seit v917 ausgelieferten Fassungen haben v920 und v923 keinen öffentlichen Tag.

## [v1.0.927] – 2026-10-12

### Sicherheit
- Bereiche, die eine Datei aus einem anderen Vivodepot-Produkt mitbringt, werden weiter alle angezeigt, mit allen Angaben.
  Entspricht die Beschreibung eines Bereichs einer von Vivodepot ausgelieferten (geprüft werden der Aufbau und jede Beschriftung
  einzeln), verhält er sich wie bisher. Sonst zeigt die Anwendung ihn als gewöhnliche Abschnitte und Felder, mit einem Rand, und
  führt ihn in der Herkunftsangabe als Erweiterung ohne geprüfte Herkunft. Ein solcher Bereich bringt keine eigenen Prüftermine,
  Assistenten oder Ausgabeformate mit; Verweise auf Personen und Stellen werden darin gelesen, nicht bearbeitet. Die Beschreibung
  und die Angaben bleiben unverändert in der Datei (U2-ADR-398, Nachtrag).
- VD-SEC-022 (hoch): Behoben in v927: Die ausgelieferten Produkte enthielten eine Schnittstelle für automatische Tests. Über sie
  konnte Programmcode, der in die Seite gelangt war, den ganzen Inhalt des geöffneten Depots auslesen, auch Angaben, die gerade
  nicht angezeigt wurden. Ein solcher Code konnte darüber außerdem ein selbst ausgestelltes Anbieter-Zertifikat als gültig prüfen
  lassen und ein Erscheinungsbild unter einer erfundenen Anbieterkennung als geprüft einlassen. Ab dieser Fassung fehlt die
  Schnittstelle in allen ausgelieferten Produkten; jeder Auslieferungsweg weist ein Produkt ab, das sie trägt. Betroffen: die
  ausgelieferten Fassungen v787 bis v923.
  Abhilfe: auf v927 aktualisieren.

### Behoben
- Öffnete ein Produkt eine Datei, die mit einem anderen Vivodepot-Produkt angelegt war, schrieb es seine eigenen Beschriftungen
  in die Datei. Danach konnten Beschriftungen in der Lese-App oder in einem dritten Produkt in einer anderen Sprache erscheinen.
  Das Öffnen lässt die Beschriftungen in der Datei jetzt unverändert.

### Geändert
- Kennt eine Datei Felder noch nicht, die das öffnende Produkt inzwischen führt, ersetzt das Produkt die Beschreibung des
  Bereichs in der Datei durch seine eigene, statt einzelne Felder anzuhängen. Die Angaben der Person bleiben unberührt
  (U2-ADR-243, Nachtrag).

## [v1.0.923] – 2026-10-09

### Hinzugefügt
- Das Studio fragt zuerst „Was möchten Sie anbieten?“ und zeigt sechs Kacheln; das bisherige Studio steht als „Fachebene“ einen
  Klick dahinter, zurück geht es über „Zur Auswahl“ (U2-ADR-493).
- Der Assistent „Aufnahmebogen“ führt in zwei Schritten, Einrichtung und Bogen, zum Einreichen. Rechts zeigt eine Vorschau, wie die
  Person den Bogen in ihrem Depot sieht.
- Eine Anfrage darf Felder einer Vorlage der Einrichtung mit Angabe der Stelle nennen (`bereich.<Stelle>:Feld`). Die Antwort ist die gewohnte verschlüsselte Datei und führt je
  Vorlage einen eigenen Block für die Antwort auf diese Vorlage (U2-ADR-366).

### Geändert
- Der Vorschlag aus sechs Wörtern steht beim Öffnen schon im Feld und sichtbar darüber, in jedem Feld für ein neues Passwort, auch
  in den Passwörtern für eine Person, die etwas sehen darf (Datei, QR-Code, Fach). Wer selbst tippt, ersetzt den Vorschlag ganz; die Bestätigung bleibt leer.
- Ein selbst gewähltes Passwort braucht beim Setzen und Ändern mindestens 12 statt 8 Zeichen, ebenso das Passwort für „Fach in meiner
  Datei einrichten“. Ein Depot mit kürzerem Passwort öffnet weiter; die Passwörter für die Datei und den QR-Code einer Person,
  die etwas sehen darf, bleiben bei mindestens 8 Zeichen.
- Der QR-Code für eine Person, die etwas sehen darf, bindet Formatversion und Zweck in die Verschlüsselung (U2-ADR-156). Die
  Lese-App nimmt QR-Codes der bisherigen Form noch bis einschließlich 15.11.2026 an; eine unbekannte Fassung nennt sie
  beim Namen, statt „falsches Passwort“ zu sagen.
- Das Erscheinungsbild kommt auch außerhalb des Inhalts ohne Linien aus: Kopfleiste, Seitenleiste und Fuß stehen auf Fläche. Fokus
  und Fehler behalten ihre Kennzeichnung.
- Im geöffneten Sub-Depot trägt die ganze Oberfläche den Ton des Depots, nur die Marke behält ihre helle Fläche (U2-ADR-236).
- Der Hinweis zum Einrichten in der Kopfzeile trägt kein Warndreieck mehr.
- `docs/vc-issuer/did.json` trägt den öffentlichen Schlüssel der Trust-Authority statt einer Vorlage mit Platzhalter.
- Kleinere sichtbare Änderungen: Das Studio trägt den Glas-Look, sein Kopf „VIVODEPOT Studio“ steht in einer Zeile. Das PDF
  nimmt die Töne eines Sub-Depots aus dem Erscheinungsbild-Modul. Die Stärke-Anzeige meldet unter 12 Zeichen immer „schwach“.
  Partnerfarben für ein
  Sub-Depot dürfen heller sein (Kontrast gegen Weiß und Papier mindestens 1,15 statt 1,5), müssen sich dafür deutlicher von der
  Salbei-Leiste abheben (Farbabstand ΔE2000 mindestens 12).

### Sicherheit
- VD-SEC-014 (mittel): Behoben in v923: Beim Erzeugen eines Freigabe-Links prüfte Vivodepot die Adresse der Ablage nur auf ihre Länge, die
  Seite „Freigabe abholen“ nur auf den Anfang „https://“. Beim Erzeugen wurden Adressen mit anderem Anfang, mit Zugangsdaten
  oder mit Leer- und Steuerzeichen angenommen, und die Person sah den Host nicht, bevor der Link entstand. Betroffen: der Freigabe-Link in den ausgelieferten
  Fassungen seit mindestens v670 bis v922, die Seite „Freigabe abholen“ von v803 bis v922.
  Abhilfe: auf v923 aktualisieren. Ab v923 prüft der Dialog die Adresse, nennt den Host vor dem Link
  und weist auf eine andere als die voreingestellte Ablage hin; bei Zweifel an der Ablage-Adresse eines früher erzeugten Links den
  Link neu erzeugen.
- VD-SEC-015 (mittel): Behoben in v923: Eine Anfrage konnte Felder aus der Vorlage einer Einrichtung über die interne Schreibweise des Felds ansprechen, ohne dass geprüft wurde, ob die
  anfragende Stelle diese Vorlage ausgestellt hat; das galt auch für eine unsignierte Anfrage. Die Antwort konnte so Angaben aus
  der Vorlage einer anderen Stelle zur Freigabe anbieten, und schon die Zeile unter „Diese Angaben gibt es in Vivodepot nicht:“ zeigte, dass die
  Person eine Vorlage dieser Stelle hat. Betroffen: die ausgelieferten Fassungen seit mindestens v670 bis v922.
  Abhilfe: auf v923 aktualisieren. Ab v923 löst ein Vorlagenfeld nur für die geprüfte Stelle auf, der
  die Vorlage gehört; eine bereits herausgegebene Antwort bleibt, wie sie war.

## [v1.0.922] – 2026-10-08

Enthält die nicht einzeln ausgelieferte Fassung v921.

### Hinzugefügt
- ICD-Codes zeigen immer den amtlichen Titel, daneben den Begriff aus dem Alphabetischen Verzeichnis. Was die amtliche Liste
  nicht führt, steht als „nicht amtlich“ da.
- Beispiel-Integration `examples/anfrage-antwort`: eine Anfrage bauen und eine Antwort öffnen, ohne Vivodepot-Server.
- Integratoren-Leitfaden: Datenmodell und Anfrage/Antwort auf Englisch, dazu eine deutsche Gesamtfassung.
- Die Schemas führen ein Verzeichnis ihrer Fassungen; jede Fassung bekommt eine eigene, unveränderliche Adresse unter
  `vivodepot.de/schemas/` (U2-ADR-488).
- Feldregister: CC0 steht in der Datei, jede Kennung bekommt eine feste Adresse unter `/feld/`, mit Fassungen.

### Geändert
- Die Startseite bietet „Depot anlegen“ und leiser darunter „Erst umsehen“. Wer in der Umschau etwas eintragen will, kommt
  direkt zu „Depot anlegen“; nach dem Anlegen steht der Fokus wieder im angeklickten Feld. Die Knöpfe der Umschau nennen ihr
  Feld, zum Beispiel „Geburtsdatum eintragen“.
- Die Seitenleiste zeigt ihre Ebenen deutlicher, und der Eintrags-Dialog nimmt den Fokus.
- In Listen steht der erste Eintrag im Bereich, darunter „Weitere(s) … hinzufügen“.
- In der Benutzersicht stehen keine technischen Markierungen mehr.
- Die öffentliche Wurzeldatei `vivodepot.html` nennt in ihrer ersten Kommentarzeile Fassung, Rolle und Prüfweg, und das README
  sagt in den ersten Zeilen, dass sie das Gerüst ist.

### Behoben
- Ein Fach mit einem Bereich als Baustein enthielt auch die als sensibel markierten Felder dieses Bereichs (v787 bis v920;
  berichtigt am 21.10.2026, hier stand v917 bis v920; siehe VD-SEC-027 unter v943). Ab
  v922 gibt ein Bereich diese Felder nicht mehr her; freigegebene Felder bleiben darin. Im Fach fehlt ab v943 eine Liste ganz,
  wenn sie eine zurückgehaltene Angabe enthält; bis v937 stand sie dort mit dieser Angabe. Das Fach wird beim nächsten Speichern
  neu gebildet. Eine Datei, die schon weitergegeben wurde, bleibt, wie sie war: Wer sie weitergegeben hat, gibt die neue Datei
  weiter.
- Der Haftungshinweis steht in jedem erzeugten Dokument, auch im PDF und auf der Notfallkarte.
- Öffnet man ein Depot in einer anderen Sprache, behält die Mitschrift einer früheren Fassung ihre Schutztexte; zurückgezogene
  Fassungen zeigen ihre Sprache an.
- Der eigene Passwortwechsel im Sub-Depot behält Fächer und Ortshinweis und schreibt keinen Fach-Ausschnitt als ganzes Depot.
- Das Mitschreiben in eine Kind-Datei überschreibt keine eigene Kopie der Person mehr.
- In Safari im Tab bleibt nichts mehr nur still im Browserspeicher: „Depot anlegen“ bietet zuerst die App an, im Browser danach
  „Als Datei ablegen“, und die Erinnerung zum Sichern kommt beim nächsten Besuch, sobald es seit der letzten Datei Änderungen
  gibt.
- Eine Schriftart ohne eigene Schriftdatei fällt nie auf eine Serifenschrift zurück.
- Studio: Optionen ohne Code und Zeilen eines Format-Moduls gehen nicht mehr still verloren.
- Felder sind nachts lesbar, deaktivierte Knöpfe ebenso, und der Fokus bleibt in einem zugeklappten Feld sichtbar.
- Berichtigt: Der Ortshinweis eines Depots steht im Klartext in der Hülle. SOVEREIGNTY.md sagte zuvor, die Datei trage kein
  Klartext-Personendatum; SECURITY.md nennt in Abschnitt 6.6 jetzt jedes Feld der Hülle, das nicht verschlüsselt ist.

## [v1.0.920] – 2026-10-06

### Hinzugefügt
- Eine Beschreibung des Dateiformats des Depots für Dritte (docs/format/SPEZIFIKATION.md), dazu ein eigenständiges
  Prüfprogramm, das den Kern nicht lädt, und ein Satz Testdateien.

### Geändert
- Die Leiste zeigt nur noch die Bereiche, ohne Unterzeilen. Daten einlesen, Daten herausgeben, Herausgegeben, Meine
  Dokumente, Prüftermine und Sub-Depots stehen gesammelt unter einem eingeklappten Punkt „Austausch und Überblick“.
- Die verwalteten Depots heißen jetzt überall „Sub-Depots“.
- Studio: Beim Einreichen fragt die Maske nicht mehr nach Funktion, Anwendungsbereich und Use Case; die Telefonnummer ist
  freiwillig. Nach dem Erzeugen zeigt eine Karte, dass die Einreichung fertig ist. Die deutschen Texte sagen „Einreichung“
  und „Vorlage“ statt Submission und Template.

### Behoben
- Ein Partnerprodukt trug ab Werk den Namen des Partners, aber nicht dessen Logo, Kopfzeilenfarbe und Farben. Jetzt
  trägt es alle drei.
- Erfolgs- und Fehlermeldungen waren im Nachtmodus kaum lesbar. Jetzt haben sie genug Kontrast.

## [v1.0.919] – 2026-10-06

### Hinzugefügt
- Trägt ein Produkt die Marke einer Einrichtung, steht ihr Logo oben in den PDF-Dateien; auf Notfallkarte, Dokumenten und
  dem Widerruf einer Herausgabe steht die Marke klein im unteren Rand jeder Seite. Ab Werk bleibt das PDF, wie es war.
- Das Studio, das Vorlagen-Werkzeug für Einrichtungen, liegt jetzt im öffentlichen Repository, unter EUPL-1.2 wie die
  anderen Anwendungen.

### Geändert
- Keine Serifenschrift mehr: Alle Texte stehen in derselben Schrift.
- Die Schriften kommen aus dem Erscheinungsbild-Modul, das eigene Schriften mitbringen kann (U2-ADR-473); das PDF nimmt sie
  nur, wenn sie jedes Zeichen der Angaben darstellen, sonst die mitgelieferte Inter. Steht keine geprüfte Schrift zur
  Verfügung, entsteht kein PDF; ein Hinweis sagt das und bietet an, die Angaben als Datei herauszugeben.
- Der Code für den älteren Antwort-Umschlag ist aus der Anwendung entfernt. Die Lese-App öffnet bereits ausgegebene
  Antworten im älteren Format weiter.
- SECURITY.md beschreibt die Passwortprüfung so, wie die Anwendung sie vornimmt: Pflicht ist nur die Mindestlänge von
  8 Zeichen, alles Weitere ist ein Hinweis. Drei weitere Stellen in STANDARDS.md, SOVEREIGNTY.md und docs/pruefebene.md
  sind an den Code angeglichen.

### Behoben
- Ein Hinweis, der nur einmal erscheint, konnte ausbleiben, wenn gerade ein anderer Dialog offen war, oder von einem
  späteren Dialog überdeckt werden, etwa der Hinweis, dass sich eine Datei aus einer neueren Fassung nur lesen lässt.
  Jetzt kommt er, sobald der Dialog davor geschlossen ist.

## [v1.0.918] – 2026-10-05

### Sicherheit
- VD-SEC-012 (mittel): Behoben in v918: Einige Angaben im Dateikopf einer Depot-Datei werden beim Öffnen gelesen, bevor das
  Passwort eingegeben ist, etwa der Hinweis, wo das zweite Passwort liegt. Sie waren nicht gegen Änderung gebunden: Wer die Datei
  veränderte, konnte einen falschen Hinweis anzeigen lassen oder ein Feld hinzufügen, das beim nächsten Speichern mitging. Der
  verschlüsselte Inhalt war nicht betroffen. Betroffen: die ausgelieferten Fassungen seit v670 bis v917 (das Hinzufügen eines
  Felds seit v787).
  Abhilfe: auf v918 aktualisieren und die Datei einmal öffnen und speichern. Danach sind diese Angaben an den verschlüsselten
  Inhalt gebunden; eine Änderung meldet die Anwendung nach der Passworteingabe, veränderte fremde Felder verwirft sie.

## [v1.0.917] – 2026-10-05

### Hinzugefügt
- SD-JWT VC: Die Ausgaben im Format SD-JWT VC tragen jetzt eine Signatur (Ed25519) und enden auf `.sd-jwt`. Die Datei
  ist selbst signiert, mit einem Schlüssel, den die Anwendung aus dem Passwort der Person ableitet. Das ersetzt nicht
  die Bestätigung einer ausstellenden Stelle. Unterstützt der Browser Ed25519 nicht, entsteht eine unsignierte Datei
  mit der Endung `.jwt` (U2-ADR-457).
- Die Lizenzhinweise zu LOINC und SNOMED CT (Global Patient Set) stehen im Wortlaut in den Einstellungen.
- Hilfe: drei neue Themen („Lese-App“, „Daten einlesen“, „Daten herausgeben“). Das Thema „Depot und Passwort“ sagt
  jetzt, was gilt, wenn Sie einen Wiederherstellungs-Code eingerichtet haben.

### Geändert
- Vorführungen: Die Notiz steht auf einem eigenen Platz und bleibt im Bild, auch hinter Dialogen und auf dem Handy.
  Die Sicherungsanzeige zeigt „Beispiel — wird nicht gespeichert“. Eine Demo fragt beim Verlassen nicht mehr nach,
  und ihre Einstiegsseite leitet nicht mehr weiter, sondern zeigt den Bau-Commit und einen Knopf „Demo starten“.
- Jeder verschlüsselte Teil der Depotdatei wird auf das nächste volle Kilobyte aufgefüllt. Wer mehrere Fassungen einer
  Datei aufbewahrt, etwa ein Cloud-Anbieter, sieht an der Länge nicht mehr, ob sich ein Teil um weniger als ein Kilobyte
  geändert hat. Die Datei wird dadurch um 6 bis 10 % größer (U2-ADR-464).
- Außen trägt die Datei eine Marke, an der die App erkennt, ob zwei Dateien denselben Stand haben. Ältere
  Fassungen öffnen die neue Datei (U2-ADR-464).
- Hinweise zur Netzverbindung berichtigt: Bei der gehosteten Fassung fragt die Anwendung nach Aktualisierungen. Die Hilfe
  „Was wir nicht sehen“ und der Hinweis bei „Nach neuer Version suchen“ sagen jetzt nur noch, was trägt: Die Anwendung
  sendet keine Daten aus Ihrem Depot an einen Server.
- Der Hinweis zum Ablageort sagt jetzt, dass jeder mit der Datei ihn lesen kann, ohne Passwort und ohne die App, und rät
  zu einer unpräzisen Angabe.
- Bringt eine Datei die Kopie eines mitgelieferten Auszugs aus einer früheren Fassung mit, ersetzt die App sie beim
  Öffnen durch die aktuelle Fassung und vermerkt das nach dem Öffnen und in den Einstellungen. Eine veränderte Kopie
  bleibt, wie sie ist.
- Im Studio und beim Sichern in „Schlüssel teilen“ werden private Schlüssel nur noch mit Passwort gespeichert
  (Dateiendung `.vdkey`).
- Die Ausgabe heißt jetzt „Bildungsangaben (maschinenlesbar)“, vorher „Bildungsnachweise (maschinenlesbar)“.

### Behoben
- Firefox fragte beim ersten Sichern ohne Vorwarnung, ob die Seite Daten dauerhaft speichern darf. Jetzt sagt ein Hinweis
  vorher, warum und was „Erlauben“ bewirkt — nur in Firefox, dem Browser, der fragt. Unter „Sichern & Wiederherstellen“
  steht dauerhaft, wann ein Browser das Depot löschen kann, mit dem Knopf „Sicherungskopie erstellen“ direkt darunter.

## [v1.0.857] – 2026-10-02

### Hinzugefügt
- Namen und Anschrift in getrennten Feldern (U2-ADR-467): Personen haben Familienname und Vornamen, Identität und
  Personen haben Straße, Hausnummer, Postleitzahl und Ort. Die bisherigen Einträge bleiben stehen. Aus einer bisherigen
  Anschrift schlägt die Anwendung die Teile nur vor; sie gelten erst, wenn die Person sie übernimmt. Namen werden nie
  automatisch zerlegt. FHIR, vCard, der selbst ausgestellte Nachweis über die Person und die Dokumente nutzen die
  getrennten Teile; XMeld liest sie getrennt ein.
- Beim Export als HL7 FHIR IPS wählt man die Sprache der festen Sätze (Narrative, Leer-Hinweise, Herkunft): alle 24
  EU-Amtssprachen, voreingestellt Englisch. Codes und die eigenen Einträge bleiben, wie sie sind. Die englischen
  Leer-Hinweise sind die amtlichen Sätze der eHDSI (MyHealth@EU); eine noch nicht unabhängig geprüfte Übersetzung sagt das
  in der Auswahl und im Export (U2-ADR-458).
- Passwort: Jedes Feld für ein neues Passwort bietet „Passwort vorschlagen“ an, sechs zufällige Wörter aus einer Wortliste
  der Produktsprache. Der Vorschlag lässt sich ersetzen und vorlesen; die Bestätigung tippt man selbst. Wer ein eigenes
  Passwort wählt, sieht einen Hinweis, gesperrt wird nichts (U2-ADR-463).
- Weichen der Stand auf dem Gerät und die geöffnete Datei voneinander ab, gibt es neben der Wahl einer Seite „Beide
  zusammenführen“. Listen werden Eintrag für Eintrag zusammengeführt: Was nur eine Seite geändert hat, wird übernommen,
  wo beide etwas geändert haben, wird gefragt. Ein gelöschter Eintrag kehrt nicht zurück, eine Änderung geht nicht ohne
  Rückfrage verloren (U2-ADR-463).
- Die Anwendung kann sich den Speicherort der Depotdatei merken, nur nach Zustimmung und in Browsern, die das
  unterstützen. Die nächste Sicherungskopie geht dann ohne Dateidialog in dieselbe Datei. In den Einstellungen steht der
  gemerkte Ort mit „Speicherort vergessen“ (U2-ADR-031).
- In der installierten Desktop-App von Chrome und Edge öffnet ein Doppelklick auf die Depotdatei die Anwendung mit dieser
  Datei; sie wird das Speicherziel. Ist schon ein Depot offen, wird es zuerst geschlossen, mit Warnung, falls etwas
  ungesichert ist (U2-ADR-463).
- Anfragen per QR-Code: Das Studio erzeugt für eine signierte Anfrage eine kompakte Form, die die Stelle unter einer
  kurzen Adresse ablegt; der QR-Code trägt nur diese Adresse und bleibt so vom Aushang lesbar. Die Anwendung liest die
  kompakte Form aus Link und eingefügtem Text, prüft die Signatur wie bisher und liest Anfragen in der bisherigen Form
  weiter. Die Anwendung selbst lädt nichts; die kurze Adresse ruft das Handy auf, dafür braucht es ein Netz (U2-ADR-460).

### Geändert
- Vivodepot Studio liegt jetzt unter register.vivodepot.de/studio.html; die bisherige Adresse leitet dorthin weiter.
  Lese-App, „Schlüssel teilen“ und der VC-Issuer zeigen wie das Studio im Kopf den Produktnamen und einen Link zur Seite
  der Marke (U2-ADR-362).

### Behoben
- Wurde bei offenem Depot eine zweite Fassung derselben Depotdatei geöffnet, bot die Anwendung die abweichenden Angaben
  nie zum Zusammenführen an: der Vergleich fand das Depot nicht und brach ab (U2-ADR-463).
- In einer älteren Datei mit eigenem Sprachmodul erschienen Texte, die es in diesem Modul noch nicht gab, auf Deutsch,
  auch wenn die Anwendung eine andere Sprache hatte. Sie kommen jetzt aus der Sprache der Anwendung; die Lese-App zeigt
  sie ersatzweise auf Englisch, wenn es sie dort gibt, sonst auf Deutsch, und kennzeichnet das (U2-ADR-463).
- Der FHIR-Export nahm bei einer vertretenden Person das letzte Wort des Namens als Familiennamen, und beim Anlegen eines
  Sub-Depots für ein Kind wurde das erste Wort des Namens als Vorname eingesetzt. Beides nimmt die Teile jetzt nur aus
  den eigenen Feldern oder lässt sie leer (U2-ADR-467).

## [v1.0.843] – 2026-10-01

### Hinzugefügt
- PBKDF2-Iterationen je Kryptoversion (U2-ADR-271, Entscheidung vom 04.09.2026, nachgetragen): eine Zuordnung außerhalb des
  gepinnten Krypto-Blocks hält fest, welche Iterationszahl zu welcher Kryptoversion gehört — je erlaubte Version ein Eintrag,
  heute überall dieselbe Zahl. Eine
  Erhöhung geht damit nur über einen Versionssprung; jede Fundstelle des Werts im ausgelieferten Bestand ist an ihn gebunden.
- Sub-Depot: Zum 18. Geburtstag der vertretenen Person erinnert die Anwendung an die Übergabe, im Prüfblatt und im
  Kalender.
- Sub-Depot: Widerspricht die vertretene Person einer Handlung, wird das festgehalten, bei jeder weiteren Handlung
  angezeigt und nie still gelöscht.
- Sub-Depot: Das Kind übernimmt sein Depot später allein mit seinem Passwort, ohne dass die Eltern mitwirken müssen.
  Wer das Depot führt, richtet dafür einmal einen Ort ein (Kind-Datei).
- Meine Dokumente: Ein Original lässt sich zusammen mit seinem Verwahrungsnachweis herunterladen. Ein eingelesenes
  Gesundheitsdokument ist als sensibel markiert.
- Anfragen: Die Antwort nennt, wer antwortet. Anfrage, Antwort und Notfall-Ansicht zeigen die Angaben mit lesbaren
  Beschriftungen. Die Antwort wird als JWE (RFC 7516) verschlüsselt; die Lese-App öffnet sie und Antworten im früheren
  Format.
- Vertretung: Ein Fach kann ablaufen („gilt bis“); ein abgelaufenes Fach öffnet nicht mehr. Im FHIR-Export erscheint
  die Vertretung mit ihrer Rolle und ihrem Ende.
- Bildung: Ein fremd ausgestellter Open Badge 3.0 wird als Original verwahrt und unverändert vorgezeigt.
- Vivodepot Studio: Das Werkzeug für Vorlagen heißt jetzt so und führt im Kopf zu vivodepot.de. Die Allergene Erdnuss
  und Schalenfrüchte stehen wieder zur Auswahl.
- Nachbau: Die ausgelieferten Dateien lassen sich aus dem Quelltext byte-gleich nachbauen; wie, steht in
  `DEVELOPING.md`.

### Behoben
- In der Kurzzeile eines Listeneintrags stand ein Datum ohne Beschriftung und im Format JJJJ-MM-TT („… · 2026-08-10 ·
  2026-10-15“) — welches die Frist ist, sagte die Zeile nicht. Jetzt „Gültig bis / Frist: 15.10.2026“, in der Ansicht, im
  Word-Export und in der Lese-App; ein Wächter prüft jedes Datums-Unterfeld jeder Liste.
- Die Hilfe spricht nur noch vom Sub-Depot, nicht mehr zusätzlich vom „Unterdepot“.
- Beim Export an die EUDI-Wallet trug der Dateiname den Vornamen; ein Dateiname liegt außerhalb jeder Verschlüsselung.
  Jetzt trägt er keinen Personennamen mehr, wie alle anderen erzeugten Dateien.
- Nach dem Öffnen stand das eingetippte Passwort (beim Öffnen mit dem Wiederherstellungs-Code auch Code und neues
  Passwort) weiter im ausgeblendeten Öffnen-Schirm. Er wird jetzt beim Eintritt geleert; ein Wächter hält jedes
  Geheimnis-Feld in einem Dialog oder im Öffnen-Schirm, die beide geleert werden.
- Notfallkarte: der Name steht in der Reihenfolge, die die Bürgerin gewählt hat („Familienname zuerst anzeigen“) — bisher
  immer Vorname zuerst (U2-ADR-277, Entscheidung vom 05.09.2026, nachgetragen).
- Eine über ein Fach geöffnete Vertretung konnte Angaben ändern; sie liest jetzt nur.
- FHIR-Export: ICD-10-GM und ATC tragen die Adresse aus dem deutschen Basisprofil und die Version des Codesystems.
  Bestehende Depots werden beim Öffnen umgestellt.
- Ein Exportweg hieß nach einem XÖV-Standard, den es für diese Daten nicht gibt; er heißt jetzt
  „Verwaltungs-Stammdaten“.
- Der Dialog zum Abgeben eines Sub-Depots nennt die Grenze: Ältere Sicherungskopien der eigenen Datei enthalten das
  Depot weiter.
- Studio: Der Link für Anfragen zeigt auf die ausgelieferte Fassung.

## [v1.0.842] – 2026-10-01

### Sicherheit
- VD-SEC-006 (kritisch): Behoben in v842: Ein fremdes Logikmodul konnte beim Öffnen seines Dokuments Programmcode in der
  Anwendung ausführen und damit angezeigte Depotdaten an eine fremde Adresse schicken — ohne Signatur eingelassen oder in
  einer fremden Depotdatei mitgebracht. Betroffen: Fassungen bis v841.
  Abhilfe: auf v842 aktualisieren; Module und fremde Depotdateien nur aus bekannter Quelle.
- VD-SEC-007 (kritisch): Behoben in v842: Eine fremde Depotdatei konnte über den Namen ihrer Marke, den Anbieternamen einer
  Vorlage oder die Liste einer Zusammenstellung Programmcode in der Anwendung ausführen und Daten aus der geöffneten Datei
  an eine fremde Adresse bringen. Betroffen: Fassungen bis v841.
  Abhilfe: auf v842 aktualisieren; fremde Depotdateien nur öffnen, wenn man der Absenderin
  vertraut.
- VD-SEC-008 (kritisch): Behoben in v842: Im Ausstellungswerkzeug der Trust Authority konnte eine präparierte Einreichung
  über ihre Anbieter-Kennung Programmcode ausführen. Betroffen: Schalen-Fassungen bis v841.
  Abhilfe: nichts für Nutzerinnen; Einreichungen werden nur mit v842 oder später ausgestellt.

### Behoben
- Härtung: Im Studio setzt die Antwort auf das Vereinbarungs-Angebot einer Person einen Verweis „Quelle“ nur noch
  für http(s)-Adressen; andere erscheinen als Text. In der Lese-App werden die Lückensätze, die ein signiertes
  Sprachmodul überschreiben kann, maskiert eingesetzt.

## [v1.0.818] – 2026-09-28

### Hinzugefügt
- Wiederherstellungs-Code (U2-ADR-430): nach dem Anlegen bietet die App einen erzeugten Code an (135 Bit, sieben
  Vierergruppen mit Prüfzeichen), der die Datei öffnet, wenn das Passwort vergessen ist. Voreinstellung ist
  „einrichten“; wer ablehnt, liest vorher die Tragweite. Der Code wird nur angezeigt und von Hand abgeschrieben, zur
  Kontrolle einmal eingetippt, und steht in keiner Datei, keinem Druck, keinem Export. Ein eigenes Code-Blatt wird
  ohne Code gedruckt, getrennt vom Notfall-Blatt mit dem Passwort („Nicht zum Passwort legen.“). Wer mit dem Code
  öffnet, legt im selben Schritt ein neues Passwort fest; der Code gilt weiter. In den Einstellungen: Zustand,
  neu einrichten, entfernen (mit dem Hinweis, dass ältere Kopien den Code weiter tragen). Beim Passwortwechsel gilt
  der Code weiter, wenn er eingegeben wird, sonst fällt er weg. Eine exportierte Kopie trägt ihn nie.
- Bildung: ein fremd ausgestellter European Digital Credential wird als Original verwahrt und byte-gleich vorgezeigt
  (U2-ADR-443).

### Sicherheit
- VD-SEC-004 (mittel): Teilweise behoben in v818, vollständig ab v830: Erzeugte Dateinamen trugen Personennamen
  (Übergabe-Datei eines Sub-Depots, Export-Dateien, Datei eines Empfängerkreises; bis v830 auch der Export an die
  EUDI-Wallet). Ein Dateiname liegt außerhalb der Verschlüsselung. Betroffen: alle Wege bis v811, der Export an die
  EUDI-Wallet bis v818.
  Abhilfe: auf v830 aktualisieren; ältere Dateien bei Bedarf umbenennen.

### Behoben
- FHIR-Export: `display` ist nur noch der offizielle Begriff des Codesystems oder fehlt; der eigene deutsche Name steht
  in `text`. Die mitgelieferten ICD-10-GM-Codes sind endständig (E11.90, I10.90, J45.99 statt E11.9, I10, J45.9).

## [v1.0.811] – 2026-09-27

## [v1.0.810] – 2026-09-27

### Sicherheit
- VD-SEC-003 (hoch): Behoben: Felder, die ein Assistent unter einer Bedingung ausblendet, zeigten Listen-Editor,
  Bereichsansicht, PDF und Vorlesen trotzdem. Betroffen: Fassungen bis v806.
  Abhilfe: auf v810 aktualisieren. Früher erzeugte PDFs können die ausgeblendeten Felder
  enthalten; bei Bedarf neu erzeugen und die alten nicht weitergeben.
- VD-SEC-005 (hoch): Behoben: Hatte die Person eine Bedingung für die Weitergabe festgelegt, ging der Auszug eines
  Empfängerkreises als QR-Code ohne die Vereinbarung hinaus, als Datei nicht. Betroffen: Fassungen bis v806.
  Abhilfe: auf v810 aktualisieren.

### Hinzugefügt
- JSON-Schemas (2020-12) für alle Modultypen unter `docs/<typ>-modul/`, je mit einer Probe, die Schema und
  App-Prüfung im Gleichlauf hält.

### Geändert
- Rechtsraum-Modul-Schema (`docs/rechtsraum-modul/rechtsraum-modul-schema.json`): das Pflichtfeld
  `schemaVersion` entfällt. Die App hat es nie gelesen und als unbekannt verworfen; zugleich lehnte das
  Schema `modulTyp` und `sprache` ab, die die App annimmt. Maßstab ist jetzt die Prüfung der App.
  Module mit `schemaVersion` laden weiter, das Feld wird verworfen und benannt. Siehe `docs/JURISDICTIONS.md`.
- FHIR-Export: SNOMED CT nur so, wie SNOMED International es freigegeben hat — als `display` der unveränderte Begriff
  aus dem Global Patient Set, sonst kein `display`. Die Pflicht-Wortlaute für LOINC, ICD-10-GM und ATC-GM stehen
  wörtlich im Kern, in NOTICE.md und in THIRD_PARTY_LICENSES.
- Template-Generator: die Vorschlagsliste bietet keine Allergen-Codes mehr an, das Beispielfeld „Bekannte Allergien“ ist
  Freitext, bis SNOMED International die zwei angefragten Konzepte beantwortet.

### Behoben
- Ein Stellensatz-Modul mit dem Rechtsraum ` DE` (Leerraum) oder `de` wurde angenommen und lieferte im
  deutschen Depot fremde Stellen; der reservierte Rechtsraum war nur in exakter Schreibung geschützt.
  Rechtsraum- und Sprach-Codes werden jetzt einmal normalisiert, und Prüfung, Speicherung und Nachschlagen
  benutzen denselben Wert (auch für Textsatz- und Rechtsraum-Module; `at` und `AT` sind derselbe Rechtsraum).
- Ein Logikmodul mit dem Blocktyp `constructor` (oder einem anderen vom Objekt geerbten Namen) wurde
  angenommen. Konstanten-Tabellen werden jetzt nur noch mit eigenen Einträgen nachgeschlagen.

## [v1.0.806] – 2026-09-26

### Behoben
- Einstellungen → Rechtliches verlinkt die Datenschutzerklärung der Webseite.
- Template-Generator: das Impressum verlinkt auf vivodepot.de statt Platzhalter zu zeigen; das Logo der App steht im
  Kopf, und auf schmalen Bildschirmen bleibt er bedienbar.

## [v1.0.805] – 2026-09-26

### Sicherheit
- VD-SEC-001 (hoch): Behoben: Abgewählte Angaben aus Listen wurden beim Beantworten einer Anfrage trotzdem übermittelt.
  Abhilfe: auf v805 aktualisieren.

## [v1.0.803] – 2026-09-26

### Hinzugefügt
- SMART Health Links: ein geprüftes Original der Mappe lässt sich jetzt auch über ein Manifest weitergeben; „Daten
  einlesen“ verweist auf die Abhol-Seite.
- Lese-App: die Antwort auf eine Anfrage zeigt je Angabe, ob sie aus einem geprüften Nachweis stammt oder von der Person
  angegeben ist.

### Behoben
- Template-Generator, VC-Issuer und „Schlüssel teilen“ zeigen sich in einer fremden Seite nicht mehr, sondern nur als
  oberstes Fenster.
- Vorführung: das Band verdeckte im Handy-Format die Tab-Leiste, wenn diese nach dem Laden wuchs.

## [v1.0.800] – 2026-09-25

### Behoben
- Die Einstellungen zeigten die Version als „vv1.0-rc“, jetzt „v1.0“.

## [v1.0.799] – 2026-09-25

### Sicherheit
- VD-SEC-002 (hoch): Behoben: Beim Herausgeben einer Zusammenstellung, eines Anlass-Auszugs oder einer Antwort trug der
  Rohwert einer Liste auch zurückgehaltene Angaben hinaus. Betroffen: Fassungen bis v797.
  Abhilfe: auf v799 aktualisieren. Früher erzeugte Zusammenstellungs- oder
  Anlass-Dateien können die zurückgehaltenen Angaben enthalten; bei Bedarf neu erzeugen und die alten nicht weitergeben.

## [v1.0.797] – 2026-09-25

### Behoben
- Ein Auszug aus einem Sub-Depot trägt die Personen und Institutionen, auf die seine Felder verweisen; die Antwort auf
  eine Anfrage meldete sonst etwa eine hinterlegte Bevollmächtigte als „nicht hinterlegt“.

## [v1.0.795] – 2026-09-25

### Behoben
- Die aus dem Shop ausgelieferte Fassung startet auch ohne Netz: sie bringt ihren Service Worker mit.

## [v1.0] – 2026-09-24

Erste veröffentlichte Version.
