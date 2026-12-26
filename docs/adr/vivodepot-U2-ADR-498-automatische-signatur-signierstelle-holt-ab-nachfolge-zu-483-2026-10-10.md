# U2-ADR-498: Automatische Signatur einer Einreichung — die Signierstelle holt ab, die Annahmestelle hält keinen Schlüssel

**Status:** Angenommen (10.10.2026), nicht gebaut (Nummer wird beim Landen vergeben)
**Datum:** 10.10.2026
**Kategorie:** EINREICHWEG, SICHERHEIT, ARCHITEKTUR
**Linie:** U2
**Bezug:** U2-ADR-483 (Vorprüfung im Studio; schließt die automatische Signatur ausdrücklich aus, diese ADR ist die Nachfolge für
genau diesen Punkt) · U2-ADR-172 (Zwischenstufe, Ausgabe-Schlüssel) · U2-ADR-441 (Zertifikatsweg) · U2-ADR-039 und -040 (die
Institution signiert ihre Vorlage selbst) · U2-ADR-038 und -173 (Ablauf, Widerruf, Notfall-Widerruf) · U2-ADR-009 (der Kern greift
nie auf eine Adresse zu)
**Status heute:** gilt. Die Signierstelle ist als Prozess gebaut (Nachtrag 11.11.2026); die Klausel zur Annahmestelle ist seit dem 19.12.2026 erfüllt.

## Frage

Eine Einrichtung baut im Studio eine Vorlage, signiert sie mit ihrem eigenen Schlüssel und reicht sie ein. Damit die Bürger-App
zeigt, von wem die Vorlage stammt, braucht die Einrichtung ein Zertifikat von Vivodepot. Es entsteht heute von Hand, je Anfrage
neu. Eine Signatur von Vivodepot über die einzelne Fassung einer Vorlage gibt es heute nicht.

Das Zertifikat soll ohne diese Handarbeit entstehen, und jede eingereichte Fassung soll nach bestandener Prüfung eine Signatur
von Vivodepot erhalten. Dafür muss eine Stelle am Netz Einreichungen annehmen, und eine Stelle muss mit einem
Schlüssel von Vivodepot signieren. Die Frage ist, wie beide zusammenarbeiten, ohne dass der Schlüssel in die Nähe des Netzes kommt und
ohne dass etwas signiert wird, das die Bürger-App abweisen würde.

## Entscheidung

1. **Zwei Stellen, eine Richtung.** Die **Annahmestelle** steht am Netz. Sie nimmt Einreichungen entgegen und legt sie ab. Sie hält
   keinen Signierschlüssel und kann nichts signieren. Die **Signierstelle** hält ihren Signierschlüssel. Sie nimmt keine
   eingehenden Verbindungen an: Sie holt die abgelegten Einreichungen selbst ab und legt das Ergebnis zurück.
2. **Der Schlüssel bleibt in der abgeschotteten Stelle.** Der Schlüssel der Signierstelle steht nie in der Annahmestelle, in einer
   Datenbank oder in einem Repository. Er ist nicht exportierbar. Wo die Signierstelle läuft, ist eine eigene Entscheidung über die
   Verwahrung im Dauerbetrieb; das Abholen ist so gebaut, dass es jeden dieser Orte trägt.
   Der Schlüssel der Signierstelle ist ein eigener Schlüssel mit eigenem Zertifikat unter dem Anker. Er ist nicht der
   Ausgabe-Schlüssel, der Zertifikate für Einrichtungen ausstellt (U2-ADR-172), und er zeichnet nichts außer Prüfvermerken.
3. **Die Signierstelle urteilt selbst.** Sie fährt die Prüfung nach den veröffentlichten Prüfregeln an der abgeholten
   Einreichung. Ein Urteil, das die Annahmestelle, das Studio oder die Einreichung mitbringt, zählt nicht. Die Annahmestelle darf
   eine Einreichung vorab ablehnen; ein „bestanden“ kann sie nicht aussprechen.
4. **Signiert wird nur bei „bestanden“.** Bei „gemeldet“, „abgewiesen“, bei einer Art ohne Regelsatz (U2-ADR-483 Nr. 4) und bei
   jeder Prüfung, die wirft, fehlt oder etwas Unerwartetes liefert, entsteht keine Signatur. Diese Fälle gehen an einen Menschen
   oder zurück an die Einrichtung, mit Grund und Fundstelle.
5. **Gebunden an die Einreichung.** Die Signatur der Signierstelle steht über einem Prüfvermerk aus festen Zeilen. Er nennt die
   Signierstelle, die Herausgeberin, ihren Schlüssel, den Fingerabdruck des von ihr signierten Inhalts, die Fassung der
   Prüfregeln, die Fassung des Kerns und das Ausstelldatum. Der Fingerabdruck geht über genau die Bytes, die die Herausgeberin
   signiert hat. Ändert sich ein Zeichen des Inhalts, gilt der Vermerk nicht mehr. Ob und wie die Bürger-App den Vermerk beim
   Einlass nachrechnet und anzeigt, ist eine eigene Entscheidung und steht nicht in dieser ADR.
6. **Identität vor Signatur.** Die Signierstelle signiert nur für eine Herausgeberin, die freigeschaltet ist, deren Zertifikat
   gilt und nicht widerrufen ist und deren Einreichung mit dem Schlüssel aus diesem Zertifikat signiert ist. Die Freischaltung
   liegt bei der Signierstelle, nicht in der Ablage der Annahmestelle: Ein Eintrag dort macht niemanden zur Herausgeberin. Wie die
   Identität bestätigt wird, ist ein tauschbarer Schritt vor der Freischaltung und nicht Teil dieser Entscheidung.
7. **Widerruf und Sperrliste vom ersten Tag an.** Vor jeder Signatur liest die Signierstelle die Sperrliste. Ein widerrufenes
   Zertifikat erhält keine weitere Signatur. Die Sperrliste liegt an der Signierstelle oder ist signiert und trägt einen
   fortlaufenden Stand; die Ablage der Annahmestelle ist nicht ihre Quelle. Eine fehlende, unlesbare oder gegenüber dem zuletzt
   gesehenen Stand ältere Sperrliste führt zu keiner Signatur. Die Sperrliste trägt den Zeitpunkt ihrer Erzeugung; fehlt er
   oder liegt er in der Zukunft, entsteht keine Signatur. Ein Höchstalter der Liste ist vorgesehen; sein Wert ist offen, bis
   feststeht, wie oft die Liste erzeugt wird, und wird mit dem Bau der Signierstelle festgelegt. Wann ein Widerruf in der
   Bürger-App wirkt, regeln U2-ADR-038 und -173 unverändert.
8. **Begrenzung je Herausgeberin.** Die Signierstelle signiert je Herausgeberin und Zeitraum höchstens eine festgelegte Zahl von
   Einreichungen. Darüber hält sie an und meldet es; sie signiert nicht weiter, bis ein Mensch es freigibt. Die Werte stehen in der
   Konfiguration der Signierstelle. Gezählt wird, was die Herausgeberin einreicht. Prüft die Signierstelle eine schon gezeichnete
   Einreichung von sich aus erneut, weil sich die Prüfregeln oder der Kern geändert haben, zählt das nicht gegen die Zahl der
   Herausgeberin. Das Protokoll nennt bei jeder Zeile den Anlass: eingereicht oder von der Signierstelle nachgeprüft.
9. **Ein Protokoll je Signatur.** Jede Signatur und jede Ablehnung hinterlässt eine Zeile: Zeitpunkt, Herausgeberin,
   Inhalts-Fingerabdruck, Fassung der Prüfregeln, Fassung des Kerns, Urteil, Anlass. Das Protokoll wird nur fortgeschrieben; jede Zeile
   trägt den Fingerabdruck der vorigen. Den Fingerabdruck der jüngsten Zeile gibt die Signierstelle mit jedem zurückgelegten
   Ergebnis heraus. So fällt eine geänderte Zeile auf, eine mitten heraus entfernte und ein am Ende abgeschnittenes Protokoll.
10. **Was „geprüft“ heißt.** Die Signatur bestätigt die Herkunft und dass die Einreichung die veröffentlichten Prüfregeln
    bestanden hat. Sie sagt nichts über den Inhalt und seine Richtigkeit. Zertifikat und Prüfbericht verwenden das Wort nur in
    diesem Umfang.
11. **Die Annahmestelle meldet nur, was sie weiß.** Bis das Ergebnis der Signierstelle vorliegt, heißt der Stand „eingegangen“,
    nie „geprüft“ oder „signiert“.

## Verworfen

- **Der Schlüssel in der Annahmestelle.** Wer die Annahmestelle übernimmt, könnte dann im Namen von Vivodepot signieren, und kein
  Widerruf holte die bis dahin signierten Vorlagen aus den ausgelieferten Fassungen zurück.
- **Eine Signierstelle, die Aufträge entgegennimmt.** Ein offener Eingang an der Stelle mit dem Schlüssel wäre der Angriffspunkt,
  den das Abholen vermeidet.
- **Signieren auf das Urteil des Studios hin.** Das Studio läuft bei der Einrichtung. Sein Urteil ist eine Vorhersage
  (U2-ADR-483, Abgrenzung), kein Beleg.

## Abgrenzung

- U2-ADR-483 gilt weiter. Aufgehoben ist allein der Satz, die automatische Signatur sei nicht Teil der Entscheidung.
- Arten, für die es keinen Regelsatz gibt, werden nicht automatisch signiert.
- Vertrag, Entgelt und Bezahlweg stehen nicht in einer ADR.
- Der Weg, auf dem die signierte Vorlage zur Einrichtung und in die Bürger-App zurückkommt, ist eine eigene Entscheidung. Der
  Kern greift weiter auf keine Adresse zu (U2-ADR-009).
- Der Bau am Signaturweg beginnt erst, wenn der Befund MITSCHRIFT-AB-WERK-NACH-POSITION in der Befund-Ratsche geschlossen ist.
  Die Inbetriebnahme ist eine eigene Entscheidung und setzt die Entscheidung voraus, ob und wie die Bürger-App die Signatur der
  Signierstelle auswertet.

## Folgen

- Eine Einreichung wird nicht in dem Augenblick signiert, in dem sie eingeht, sondern beim nächsten Abholen. Läuft die
  Signierstelle nicht, sammelt die Annahmestelle; verloren geht nichts.
- Ändern sich die Prüfregeln oder die Einlass-Regeln des Kerns, urteilt die Signierstelle nach der neuen Fassung. Das Protokoll
  hält fest, nach welcher Fassung eine Signatur entstand.
- Der Signaturweg geht in die externe Prüfung der Kryptographie ein.

## Nachtrag 09.11.2026: Paket und Antragsdatei

Die Signierstelle liest zwei Stücke. Das Paket `vivodepot-herausgeber-antrag/2` legt die Annahmestelle ab; daraus nimmt die Signierstelle nur Kennung und Fingerabdruck der Nutzlast. Die Antragsdatei `vivodepot-herausgeber-antragsdatei/1` liegt unverändert daneben und trägt Art, Schlüssel und Angaben. Eine Einreichung zum Signieren hat dort `art: vorlage`.

Den Fingerabdruck der Angaben rechnet die Signierstelle nach derselben Regel wie der Besitznachweis. Die Anschrift gehört dazu; eine geänderte Anschrift braucht eine neue Freischaltung.

Die Entscheidung kann nicht prüfen, ob das geparste Objekt aus den Bytes stammt, deren Fingerabdruck sie vergleicht. Das schuldet der zeichnende Prozess: Er parst die Antragsdatei nur aus diesen Bytes. Abnahme beim Bau der Signierstelle als Prozess: eine Probe mit Rot-Beweis für ein getauschtes Objekt. Eigentümer: Kryptografie.

Weg zum Nachsehen: `git grep -l "vivodepot-herausgeber-antragsdatei/1" -- docs`, dort die beiden Schemata des Antrags.

## Nachtrag 10.11.2026: Höchstalter der Sperrliste

Das Höchstalter der Sperrliste beträgt 24 Stunden. Genau an der Grenze wird noch gezeichnet, eine Millisekunde darüber nicht. Für den Weg von der Sperrung zur Signierstelle gibt es noch keinen messbaren Takt, die 24 Stunden sind darum die obere Schranke: Legt der Bau des Prozesses einen Takt fest, wird das Höchstalter höchstens das Doppelte davon und bleibt höchstens 24 Stunden.

Jeder Lauf des Erzeugers erhöht den Stand um eins und erneuert den Zeitpunkt, auch ohne neuen Eintrag. Einträge kommen nur hinzu; ein Entsperren gibt es nicht. Wer nach einem Widerruf weitermachen will, bekommt einen neuen Schlüssel und ein neues Zertifikat. Jede Sperrung steht als eigene Zeile im Protokoll der Signierstelle.

Ohne den Takt läuft die Liste nach 24 Stunden ab, und es wird nicht gezeichnet. Das ist gewollt. Der Takt und das Festhalten des zuletzt gesehenen Stands gehören zum Bau der Signierstelle als Prozess; die Klausel zur Sperrliste bleibt bis dahin offen.

## Nachtrag 10.11.2026: Freischaltung

Vor einem Eintrag rechnet die Signierstelle den Besitznachweis der Antragsdatei nach; Schlüssel und Angaben kommen aus diesem Nachweis. Das Konto stammt aus der Identitätsbestätigung und nicht aus der Antragsdatei, denn dort ist es Selbstauskunft.

Ein Eintrag wird nicht ersetzt. Ändern sich die Angaben, gibt es eine neue Antragsdatei mit einem neuen Schlüsselpaar, und der alte Schlüssel kommt auf die Sperrliste.

Jeder Eintrag hat im Protokoll eine Zeile, die den ganzen Eintrag über einen Fingerabdruck bindet, auch Konto und Ablaufdatum. Ein Eintrag ohne passende Zeile fällt auf. Eine Zeile ohne Eintrag ist erlaubt, sie bleibt von einem abgebrochenen Lauf.

Die Klausel zur Freischaltung und Sperrliste bleibt offen, bis die Signierstelle als Prozess steht.

## Nachtrag 10.11.2026: Bytes des Prüfvermerks

Die Signierstelle zeichnet einen Prüfvermerk mit der Kennung `vivodepot-signierstelle-pruefvermerk/1`. Er besteht aus acht Zeilen in UTF-8, getrennt durch je ein LF, ohne LF nach der letzten Zeile und ohne BOM: Kennung des Formats, Kennung der Signierstelle, Kennung der Herausgeberin, Fingerabdruck ihres Schlüssels nach RFC 7638, Abdruck ihrer Vorlage, Fassung der Prüfregeln, Fassung des Kerns, Ausstelldatum in UTC.

Der Abdruck in Zeile 5 ist SHA-256 über die ASCII-Bytes `Kopf.Nutzlast` der kompakten JWS, ohne den dritten Teil. Eine ECDSA-Signatur lässt sich ohne Schlüssel in eine zweite gültige umformen; über die ganze JWS gerechnet fiele der Vermerk dann, obwohl sich der Inhalt nicht geändert hat. Die Entscheidung vergleicht darum zwei Dinge getrennt: die abgeholten Bytes mit dem Fingerabdruck des Antrags und den Abdruck der Vorlage mit dem, was der Prüfprozess als geprüft nennt.

Der Vermerk ist keine JWS. Eine JWS deckt `base64url(Kopf).base64url(Nutzlast)`, dieses Alphabet kennt weder LF noch Schrägstrich, und Zeile 1 enthält einen Schrägstrich. Ein Vermerk kann darum nie als Zertifikat oder Modul-Signatur gelten und umgekehrt. Ein eigener `typ` in einer JWS leistete das nicht, denn die Prüfung einer JWS liest `typ` nicht. Das Format ist darum eine eigene Zeilenform; seine Bausteine sind Standards: SHA-256, RFC 7638, Ed25519 nach RFC 8032 und ES256.

Eine Kennung hat in Vermerk, Protokoll und Freischaltliste dieselbe Form: `institution/name-de`, höchstens 1221 Zeichen aus Buchstaben ohne Umlaut, Ziffern, Punkt, Unterstrich, Bindestrich und Schrägstrich. Die Länge folgt aus der Ableitung aus dem Namen der Einrichtung, damit eine Einrichtung mit langem Namen dieselbe Prüfung bekommt wie jede andere. Jeder Abschnitt zwischen zwei Schrägstrichen beginnt mit einem Buchstaben oder einer Ziffer, damit aus einer Kennung nie eine Pfadangabe oder ein Schalter wird.

Regel „Ausgabe: anwendbarer Standard und PDF“: nicht berührt. Der Vermerk geht an den eigenen Kern, nicht an eine Stelle draußen, und er trägt keine Angaben einer Person.

Die Klausel, dass der Schlüssel der Signierstelle nichts außer Prüfvermerken zeichnet, bleibt offen, bis die Signierstelle als Prozess steht und nur über den Wächter an den Schlüssel kommt.

## Nachtrag 10.11.2026: Schlüssel und Zertifikat der Signierstelle

Die Signierstelle hat einen eigenen P-256-Schlüssel in der Secure Enclave des Signierrechners. Er ist nicht exportierbar, heißt immer `signierstelle-…` und trägt keine Biometrie. Die Enclave hält nur P-256, der Prüfvermerk ist darum ES256. (Überholt: Seit dem Nachtrag vom 12.12.2026 kommt ein ML-DSA-65-Schlüssel in der Enclave dazu, ab macOS 26.)

Der Helfer hat dafür zwei eigene Befehle. Sie nehmen keine andere Kennung, und die Befehle für Ausgabe-Schlüssel nehmen diese nicht. Der Helfer prüft die Form des Vermerks, bevor er den Schlüssel anfasst: acht Zeilen, die erste ist die Kennung des Formats, höchstens 4096 Byte. Vertraut wird diesem Schlüssel nur für Vermerke: Sein Zertifikat hat eine eigene Art, und diese Art wird nicht als Aussteller angenommen.

Das Zertifikat hat die Art `vivodepot/signierstelle` und die Kennung `vivodepot-signierstelle`, steht direkt unter dem Anker und läuft zwölf Monate. Der Ausgabe-Schlüssel stellt diese Art nicht aus, und als Aussteller-Stufe wird sie nicht angenommen.

Der Schlüssel gilt nur bei entsperrtem Rechner (`WhenUnlockedThisDeviceOnly`). Bei gesperrtem Bildschirm wird nicht gezeichnet.

Grenze: Ein Schlüssel ohne Anwesenheit zeichnet für jeden Prozess, der den Helfer unter diesem Benutzer aufrufen kann. Die Enclave schützt davor, dass der Schlüssel den Rechner verlässt, nicht davor, dass eine Schadsoftware auf dem Rechner mit ihm zeichnen lässt. Die Formprüfung gilt nur für Aufrufe über den Helfer. Ob ein anderes Programm den Verweis aus dem Schlüsselbund lesen und damit beliebige Bytes zeichnen kann, ist am Gerät nicht gemessen. Dagegen stehen die Art im Zertifikat, Obergrenze und Protokoll der Signierstelle und die Laufzeit von zwölf Monaten. Sofort widerrufen lässt sich ein Vermerk nach U2-ADR-038 nicht.

Proben starten nur einen eigenen Bau des Helfers (`-D VD_PROBE`). Er enthält keinen Code für Schlüsselbund, Secure Enclave oder Biometrie, und vor dem Start werden seine offenen Symbole geprüft. Der Auslieferungsbau wird in Proben höchstens gemessen, nie gestartet.

## Nachtrag 11.11.2026: Die Signierstelle als Prozess

Ein Lauf der Signierstelle ist eine reine Abfolge ohne Dateizugriff; eine Hülle liest und schreibt die Dateien, ein Durchlauf
je Aufruf, ohne Port. Prüfer und Signierer setzt nur die Kommandozeile ein. Je Einreichung: erst Paket, dann Datei lesen; den
Fingerabdruck über genau diese Bytes rechnen und die Antragsdatei nur aus ihnen parsen; das Urteil allein mit den Regeln aus
`docs/pruefregeln/pruefregeln.json` und den Prüfern des Kerns fällen; Freischalt- und Sperrliste lesen und den höchsten Stand der
Sperrliste festhalten, bevor entschieden wird; `entscheiden`; erst die Protokollzeile, dann zeichnen, dann das Ergebnis mit dem
Kopf des Protokolls zurücklegen. Wirft ein Schritt, wird nicht gezeichnet.

**Anlass.** Signatur- und Ablehnungszeilen nennen, ob sie auf eine Einreichung (`eingereicht`) oder eine Nachprüfung
(`nachgeprueft`) folgen. Dieselbe Einreichung erzeugt keine zweite Zeile derselben Art; fehlt nach einem Abbruch das Ergebnis,
wird ohne zweite Zeile neu gezeichnet. Eine Nachprüfung bekommt immer eine eigene Zeile.

**Obergrenze.** Die Zahlen stehen einmal, in einer Datei neben dem Lauf: höchstens fünf Signaturen je Herausgeberin
und zwanzig insgesamt je UTC-Tag. Gezählt wird aus dem Protokoll, nur Signaturen mit Anlass `eingereicht`; einen zweiten Zähler
gibt es nicht. Über fünf hält nur diese Herausgeberin an, über zwanzig der ganze Lauf. Anhalten ist kein Ablehnen: Es entsteht
weder Zeile noch Ergebnis. Weiter geht es erst nach einer Zeile `freigabe`, geschrieben mit einem eigenen Befehl; sie setzt die
Zählung des Tages ab ihrer Zeile neu an.

**Takt.** Die Sperrliste wird alle zwölf Stunden erzeugt, das Höchstalter bleibt 24 Stunden, abgeholt wird stündlich. Eingerichtet
wird der Takt auf dem Signierrechner, nicht im Repo.

**Signatur der Herausgeberin.** Ein Vorlagen-Antrag trägt keinen öffentlichen Schlüssel. Die Freischaltliste führt darum je
Eintrag den öffentlichen Schlüssel (`jwk`, nur `kty`, `crv`, `x`, sein RFC-7638-Fingerabdruck ist der des Eintrags), übernommen
aus dem Zertifikats-Antrag. Mit ihm, und nur mit ihm, prüft die Signierstelle den Besitznachweis der Vorlage (siebte Zeile: SHA-256
über die Zeichen der `vorlageJws`) und die `vorlageJws` selbst. Ein Kopf mit `jwk`, `jku`, `x5c` oder `x5u` oder mit einer
`kid`, die nicht der Fingerabdruck ist, wird abgewiesen.

## Nachtrag 11.11.2026: Abholweg über das Gateway

Die Signierstelle holt über drei Pfade des Gateways ab: `liste`, `eintrag/<teil>` und `ergebnis/<teil>` unter
`/herausgeber/signierstelle/`. Die Verbindung geht immer von der Signierstelle aus. Jede Anfrage ist nach RFC 9421 signiert, mit
`created`, einer frischen `nonce` je Anfrage, `keyid` (RFC-7638-Fingerabdruck) und `ecdsa-p256-sha256`; ein `PUT` trägt dazu
`content-digest` nach RFC 9530. Die Signaturbasis entsteht in einer einzigen Datei, die das Gateway als Kopie führt.

Gezeichnet wird mit einem **eigenen Schlüssel** in einem eigenen Helfer, dem Zugangsschlüssel (`signierzugang-…`, P-256). Er zeichnet nur
Signaturbasen dieser Form, der Schlüssel der Signierstelle (`signierstelle-…`) nur Prüfvermerke. Jeder Helfer prüft seine Form
vor dem Schlüsselzugriff selbst. Der Helfer des Zugangs nimmt nur Kennungen `signierzugang-…`; der Helfer der Signierstelle findet den
Zugangsschlüssel nicht, weil er unter einem eigenen Dienst liegt. Der Zugangsschlüssel
belegt nur, dass die Anfrage von der Signierstelle kommt; er zeichnet nichts, was eine Nutzerin oder ein Prüfer je sieht.

Das Gateway gibt die Antragsdatei byte-gleich heraus, die Kontaktadresse nie, und schreibt auf diesem Weg nur das Ergebnis
zurück. Antwortet es nicht oder mit einem Fehler, endet der Lauf ohne Protokollzeile, und der nächste Takt versucht es wieder.
Die Gateway-Seite der drei Pfade folgt in einem eigenen Schritt; bis dahin holt die Signierstelle über den Ablage-Ordner ab.

**Ergänzung vom 20.12.2026, eigener Helfer:** Die Befehle `zugang-erzeugen` und `zugang-zeichnen` stehen nur in
einer eigenen Quelle. Der Schlüsselbund erkennt einen Helfer an seinem Bau. Stünden die Befehle im Helfer der
Signierstelle, änderte sich dessen Bau, und macOS fragte für jeden ihrer Schlüssel nach dem Passwort. Die Helfer des Ausgabe-Schlüssels und
der Signierstelle bleiben darum unverändert. Der Verweis des Zugangsschlüssels liegt im Schlüsselbund unter einem eigenen Dienst
(`de.vivodepot.signierzugang`), den die anderen Helfer nicht lesen.

**Ergänzung vom 20.12.2026, keine Biometrie:** Der Zugangsschlüssel trägt keine Biometrie, wie der Schlüssel der Signierstelle (Nachtrag
vom 10.11.2026). Er holt Anträge ab und legt Ergebnisse ab, ohne dass jemand davorsitzt. Module signiert er nicht. Es gilt dieselbe Grenze: Er
zeichnet für jeden Prozess, der den Helfer unter diesem Benutzer aufrufen kann, und nur bei entsperrtem Rechner.

**Ergänzung vom 20.12.2026, warum der erste Schritt P-256 ist:** Die Doppelsignatur der eigenen Kette (Nachtrag vom 12.12.2026) gilt für
Zertifikat und Vermerk. Die Anfrage an das Gateway ist eine Anmeldung und kein Teil dieser Kette: Sie gilt nur im Zeitfenster und belegt
später nichts.
- Wer den Zugangsschlüssel bricht, kann sich als Signierstelle anmelden, Einreichungen lesen und falsche Ergebnisse ablegen, zum
  Beispiel eine Ablehnung.
- Einen Prüfvermerk kann er nicht fälschen. Der braucht beide Signaturen, ES256 und ML-DSA-65, unter dem Zertifikat der Signierstelle.
- Der Zugangsschlüssel wird ohne Zeremonie getauscht: neuer Schlüssel, neuer öffentlicher Teil am Gateway.
- Das Register der Verfahren zu RFC 9421 (IANA, „HTTP Signature Algorithms“) führt neben `ecdsa-p256-sha256` auch `ml-dsa-65`
  (nachgesehen am 20.12.2026). Ein eingetragenes Post-Quanten-Verfahren gibt es also. Ob die Anfrage dazu eine zweite Signatur mit
  ML-DSA-65 trägt, wird entschieden, bevor der erste Zugangsschlüssel angelegt wird und bevor die Gateway-Seite gebaut ist.

## Nachtrag 30.11.2026: Der Rückweg des Vermerks

**Frage.** Die Signierstelle legt je Einreichung ein Ergebnis zurück (`vivodepot-signierstelle-ergebnis/1`); bei einer Signatur
trägt es `signierstelleVermerk: { vermerk, signatur, zertifikatJws }`, genau das dritte Stück, das der Einlass des Kerns seit dem
Nachtrag vom 29.11.2026 zu U2-ADR-499 im Bündel jeder Herausgeberin verlangt. Der Issuer las dieses Ergebnis nicht ein; ein Bündel
aus dem Issuer kam darum ohne Vermerk an und wurde abgewiesen.

**Entscheidung.**
1. Das Ergebnis ist das Stück. Der Rückweg ändert den Block `signierstelleVermerk` nicht und baut ihn nicht neu; der Issuer erzeugt
   und signiert nie einen Vermerk.
2. Zugestellt wird das Ergebnis als Datei: Die Herausgeberin wählt es im Issuer, oder sie übergibt es der Kommandozeile
   (`tools/modul-erzeugen.js --buendel … --signierstelle-ergebnis … --ausgabedatei …`, die nur anhängt und nichts signiert). Kein
   Netzzugriff im Kern und im Issuer (U2-ADR-009). Der Abruf über die Annahmestelle bleibt offene Klausel dieser ADR; bevor er gebaut
   wird, legt ein Report-before-Build ihn fest.
3. Der Issuer prüft nur die Passung zu genau diesem Bündel: Kopfzeile, Herausgeberin (Zeile 3), Fingerabdruck ihres Schlüssels nach
   RFC 7638 (Zeile 4), SHA-256 über `Kopf.Nutzlast` der Modulsignatur (Zeile 5). Signatur des Vermerks und Kette der Signierstelle
   prüft er nicht. Passt etwas nicht, hängt er nicht an und nennt den Grund. Ein Bündel, an das der Issuer angehängt hat, ist damit
   nicht „geprüft“.
4. Einzige Prüfstelle bleibt der Einlass des Kerns, wortgleich in der Lese-App; er ändert sich nicht.
5. Eine Stelle zum Anhängen: `signierstelleVermerkAnhaengen` im Issuer. Die Kommandozeile und die Proben-Hilfe
   (`tests/helfer/modul-signiert-einlassen.js`) hängen über sie an. Die Proben-Hilfe erzeugt ihren Vermerk weiter als Attrappe unter
   einem Test-Anker; diese Attrappe ist kein Rückweg für echte Bündel.
6. Ausgabe: Das Bündel bleibt im bestehenden JSON-Format, mit einem Feld mehr, das der Kern schon liest. PDF und QR sind nicht
   berührt; das Bündel ist eine Werkzeug-Ausgabe der Herausgeberin, keine Ausgabe von Daten einer Person.
7. Das signierte Ergebnis trägt zusätzlich `modulSignaturJws`, genau die geprüften Bytes der Vorlage, über deren Abdruck Zeile 5 steht
   (Format unverändert `/1`). Fehlt dem Bündel die Modulsignatur, nimmt die Anhänge-Funktion sie aus dem Ergebnis, mit derselben
   Passungsprüfung; ein eigenes Bündelfeld gewinnt. Das Zertifikat der Herausgeberin trägt das Ergebnis nicht, es bleibt bei ihr
   (Entscheidung vom 30.11.2026).

## Nachtrag 12.12.2026: Die Signierstelle unter v3 (zwei Schlüssel, Vermerk doppelt signiert)

Die Signierstelle gehört zur eigenen Kette, und die bleibt nie klassisch (U2-ADR-486, Doppelsignatur der eigenen Kette). Damit
ändert sich der Nachtrag vom 10.11.2026 zu Schlüssel und Zertifikat:

1. Die Signierstelle hat zwei Schlüssel in der Secure Enclave des Signierrechners: P-256 (ES256, RFC 7518 §3.4) und ML-DSA-65
   (FIPS 204; JWK `kty AKP` nach RFC 9964). Beide sind nicht exportierbar, tragen keine Biometrie und gelten nur bei entsperrtem
   Rechner. Der ML-DSA-Schlüssel steht unter `<kennung>-pq`. Der Schlüssel-Befehl der Signierstelle legt mit `--anlegen` beide an,
   mit `--anlegen-pq` nur den zweiten zu einem bestehenden P-256-Schlüssel. Bedingung: Apple-Silizium und macOS 26 oder neuer.
2. Das Zertifikat der Signierstelle ist ein VC 2.0, doppelt signiert unter dem Anker-Paar. `credentialSubject` hat die Form der
   W3C Controlled Identifiers 1.0 mit beiden Schlüsseln in `verificationMethod` und `assertionMethod`. Jede `id` endet auf den
   Thumbprint ihres Schlüssels (RFC 7638; für AKP RFC 9964 §6). Der Kern prüft es nur unter dem Anker-Satz.
3. Der Vermerk ist ein JWS in JSON General Serialization (RFC 7515 §7.2.1). `payload` sind die acht Zeilen (Nr. 5, unverändert
   `/1`), `signatures` hat genau zwei Einträge mit geschütztem Kopf `{alg, kid}`: ES256 und ML-DSA-65. Beide müssen gelten.
   Eine Kompaktform oder eine Einzelsignatur gibt es nicht, auch nicht übergangsweise: Vor v3 ist kein Vermerk ausgestellt worden.
4. Der Helfer zeichnet je Signatur die JWS-Eingabe `Kopf.Nutzlast`. Vor dem Schlüssel prüft er den Kopf (`alg` aus den zwei
   Verfahren, `kid`) und die Form der Nutzlast. Vor der Signatur prüft er, dass der `kid` auf den Thumbprint des gewählten
   Schlüssels endet. Die Grenze aus dem Nachtrag vom 10.11.2026 gilt für beide Schlüssel unverändert.
5. Das Ergebnis des Laufs trägt `signierstelleVermerk: { jws, zertifikatJws }`. Das Feld `signatur` auf oberster Ebene entfällt;
   `vermerk` (die acht Zeilen) bleibt für das Protokoll. Issuer und Studio hängen nur ein JWS mit genau zwei Signaturen an.
6. Ist ein Schlüssel der Signierstelle in der Widerrufsliste, gilt ihr Zertifikat nicht mehr. Der Widerruf geht jedem Datum und
   jeder Erneuerung vor.

**Weg zum Nachsehen:** `node --test tests/signierstelle-v3.test.js` · `_signierstelleVermerkPruefen`, `_signierstelleWiderrufen` in
`vivodepot.html` · `zeichnenDoppel`, `pruefenDoppel` in der Bibliothek des Prüfvermerks.

## Nachtrag 23.12.2026: Antragsdatei in Fassung 2

Die Zeilen der Angaben tragen zwei feste Texte und einen Feldnamen, die einen Rechtsraum nennen. Fassung 2 ist neutral: das Feld heißt
`taxId`, die festen Zeilen lauten `no-tax-id` und `no-jurisdiction`. Die festen Zeilen gehören zum gezeichneten Text und kommen darum aus dem
Verfahren, nie aus einem Modul. Zahl, Reihenfolge und Prüfung der zehn Zeilen sind gleich geblieben.

1. Die Antragsdatei nennt ihre Fassung in `format` (`vivodepot-herausgeber-antragsdatei/2`), die erste Zeile der Angaben nennt sie noch einmal
   (`vivodepot-herausgeber-angaben/2`). Damit ist die Fassung mitgezeichnet; dieselben Angaben ergeben in beiden Fassungen verschiedene
   Fingerabdrücke. Der Besitznachweis (`/2`) ist unverändert.
2. Das Studio schreibt nur Fassung 2. Fassung 1 wird nur noch gelesen; ihre Zeilen stehen eingefroren in `crypto/issuer-form-v1.js`, mit
   Prüfsumme in `tools/source-files.json`. Die Tabelle ihrer zwei freiwilligen Felder steht in `tools/issuer-form-v1-fields.json`, mit Prüfsumme im
   Ladeweg. Keine Anwendung erhält diese Dateien.
3. Eine unbekannte Fassung und ein Feld der jeweils anderen Fassung werden abgewiesen.
4. Ein Eintrag der Freischaltliste nennt die Fassung seiner Angaben in `detailsVersion`. Fehlt das Feld, gilt Fassung 1; bestehende Einträge und
   ihre Protokollzeilen bleiben unverändert gültig.
5. Stehen Datei und Eintrag in verschiedenen Fassungen, prüft die Signierstelle zuerst den Besitznachweis der eingereichten Datei. Erst danach
   rechnet sie die Angaben genau dieser Datei in der Fassung des Eintrags nach und vergleicht.
6. Reihenfolge der Auslieferung: Ein Studio, das Fassung 2 schreibt, geht erst hinaus, wenn Annahmestelle und Signierstelle Fassung 2 lesen.
   Sonst weist die Annahme jeden neuen Antrag ab.

**Weg zum Nachsehen:** die Proben in der Klausel zu Fassung 1 am Ende · `grep -c "ohne-ust-idnr" vivodepot-studio.html` → 0

## Nachtrag 24.12.2026: Der Bau setzt die Rechenregeln ins Studio ein

Das Studio trug den Block `HERAUSGEBER_FORM` als Kopie. Verlangt sind gleiche Bytes im gezeichneten Text, nicht eine Kopie in der Quelldatei.

1. Die Quelldatei des Studios trägt nur noch den leeren Platz `SOURCE-BLOCK`. Der Bau setzt den Block aus `tools/lib/herausgeber-form.js` Byte für Byte
   ein (`tools/lib/source-files.js`). Die Prüfsumme des Blocks steht in `tools/source-files.json` unter `blocks`.
2. Fehlt der Block, ist er geändert oder nicht eingetragen, wird kein Studio gebaut. Vor der Auslieferung prüft der Bau das noch einmal am fertigen
   Text: Der Block steht genau einmal da und trägt die Prüfsumme der Liste.
3. Reihenfolge und Beschriftung der Felder für die Anschrift stehen im Registermodul des Studios. Die vier Teile, die der gezeichnete Text bindet
   (`strasse`, `plz`, `ort`, `land`), müssen dort als Pflichtfeld stehen, sonst wird kein Studio gebaut. Dasselbe gilt für die Angaben, die ein
   Rechtsraum verlangt (`legalFields`): Die Rechtsform muss dort als Pflichtfeld stehen, die Steuernummer darf fehlen. Ihre Zeile steht im
   Studio-Modul des Rechtsraums, die Rechtsform im Registermodul.
4. Kennungen, Felder, Reihenfolge und Muster sind unverändert, die Annahmestelle und die Signierstelle ebenso.
5. `tools/lib/herausgeber-form.js` liegt damit auch im öffentlichen Stand: Der Block stand dort schon im Studio, und ohne die Datei baut er nicht.

**Weg zum Nachsehen:** `node --test tests/source-files.test.js` · `grep -c "vivodepot-herausgeber-angaben" vivodepot-studio.html` → 0

```yaml
konformitaet:
  - aussage: >-
      Die Annahmestelle hält keinen Signierschlüssel und kann keine Signatur erzeugen.
    zustand: erfuellt
    herkunft: >-
      U2-ADR-498 (10.10.2026), geteilt 11.11.2026; erfüllt am 19.12.2026. Beleg im Gateway-Repository (die Annahmestelle ist
      dessen Worker): tests/kein-signierweg.test.js liest den Quelltext unter src/ und findet keinen Signierweg, mit Rot-Beweis;
      gelandet mit Commit 2fac83b (01.12.2026), am 19.12.2026 erneut grün (3 Proben). Aus diesem Repository ist die Probe
      nicht ausführbar.
  - aussage: >-
      Die Signierstelle holt über das Gateway nur mit signierten Anfragen ab; eine Anfrage ohne Signatur, mit gekippter Signatur,
      mit fremdem Schlüssel, außerhalb des Zeitfensters oder mit wiederholter nonce wird abgewiesen. Ein Teil aus der Liste, der
      kein Schlüssel einer Einreichung ist, wird nie gezeichnet, und ein Netzfehler endet ohne Protokollzeile.
    zustand: prüfbar
    pruefung:
      - tests/signierstelle-ablage-gateway.test.js "das Gateway weist ab"
      - tests/signierstelle-ablage-gateway.test.js "Abgleich: ein Teil oder eine Fortsetzungsmarke"
      - tests/signierstelle-ablage-gateway.test.js "ein Netzfehler beendet den Lauf ohne Zeile"
      - tests/http-signatur-basis.test.js "jede fremde Form fällt ab"
    herkunft: U2-ADR-498, Nachtrag 11.11.2026
  - aussage: >-
      Der Zugangsschlüssel zeichnet nur Signaturbasen des Abholwegs, der Schlüssel der Signierstelle nur Prüfvermerke. Der
      Helfer des Zugangs weist fremde Kennungen ab, bevor er einen Schlüssel berührt; der Helfer der Signierstelle findet den
      Zugangsschlüssel nicht, weil er unter einem eigenen Dienst liegt.
    zustand: prüfbar
    pruefung:
      - tests/signierstelle-ablage-gateway.test.js "der Helfer (Probe-Bau) nimmt nur Zugangsschlüssel"
      - tests/signierstelle-ablage-gateway.test.js "der Zugangsschlüssel zeichnet nur Signaturbasen"
    herkunft: U2-ADR-498, Nachtrag 11.11.2026
  - aussage: >-
      Die Signierstelle nimmt keine eingehenden Verbindungen an.
    zustand: prüfbar
    pruefung:
      - tests/signierstelle-prozess.test.js "kein Port, kein Netz außer dem Abholweg"
    herkunft: U2-ADR-498 (10.10.2026), geteilt 11.11.2026
  - aussage: >-
      Signiert wird nur bei dem Urteil „bestanden“, das die Signierstelle selbst gefällt hat; jedes andere Urteil, eine Art ohne
      Regelsatz und eine werfende oder fehlende Prüfung führen zu keiner Signatur.
    zustand: prüfbar
    pruefung:
      - tests/signierstelle-prozess.test.js "Abgleich: gezeichnet wird nur auf das eigene"
      - tests/signierstelle-entscheidung.test.js "ein mitgebrachtes „bestanden“ oder „freigeschaltet“"
    herkunft: U2-ADR-498 (10.10.2026)
  - aussage: >-
      Die Signatur der Signierstelle steht über einem Prüfvermerk, der den Fingerabdruck der von der Herausgeberin signierten
      Bytes trägt. Für eine Einreichung mit einem geänderten Zeichen und für andere Bytes gilt sie nicht. Der Schlüssel der
      Signierstelle zeichnet nichts außer Prüfvermerken.
    zustand: prüfbar
    pruefung:
      - tests/signierstelle-prozess.test.js "die Bytes binden"
      - tests/signierstelle-prozess.test.js "der Signierer wird nur über"
      - tests/pruefvermerk.test.js "andere Bytes, falsche Länge und fremder Schlüssel"
      - tests/pruefvermerk.test.js "der Signierer sieht nur Vermerke"
    herkunft: U2-ADR-498 (10.10.2026)
  - aussage: >-
      Ohne Freischaltung an der Signierstelle, mit abgelaufenem oder widerrufenem Zertifikat oder mit einer Einreichung, die nicht
      mit dem Schlüssel aus dem Zertifikat signiert ist, entsteht keine Signatur; ebenso wenig mit einer fehlenden, unlesbaren
      oder zurückgedrehten Sperrliste, mit einer Sperrliste ohne Erzeugungszeitpunkt oder mit einem Erzeugungszeitpunkt in der
      Zukunft. Ein Eintrag in der Ablage der Annahmestelle ersetzt weder die Freischaltung noch die Sperrliste.
    zustand: prüfbar
    pruefung:
      - tests/signierstelle-prozess.test.js "Freischaltung und Sperrliste: nur aus der Liste"
      - tests/signierstelle-entscheidung.test.js "jede einzelne Abweichung vom guten Fall"
    herkunft: U2-ADR-498 (10.10.2026)
  - aussage: >-
      Über der festgelegten Zahl je Herausgeberin und Zeitraum hält die Signierstelle an und signiert nicht weiter.
    zustand: prüfbar
    pruefung:
      - tests/signierstelle-prozess.test.js "Obergrenze je Herausgeberin"
      - tests/signierstelle-prozess.test.js "Obergrenze gesamt"
    herkunft: U2-ADR-498 (10.10.2026)
  - aussage: >-
      Jede Signatur und jede Ablehnung steht im Protokoll; eine geänderte Zeile, eine entfernte Zeile und ein am Ende
      abgeschnittenes Protokoll fallen auf, das abgeschnittene am Fingerabdruck der jüngsten Zeile, den die Signierstelle mit
      jedem Ergebnis herausgibt.
    zustand: prüfbar
    pruefung:
      - tests/signaturprotokoll.test.js "eine geänderte Zeile fällt auf"
      - tests/signaturprotokoll.test.js "eine mitten heraus entfernte Zeile"
      - tests/signaturprotokoll.test.js "ein am Ende abgeschnittenes Protokoll"
      - tests/signierstelle-prozess.test.js "der gute Fall: Zeile, Vermerk"
    herkunft: U2-ADR-498 (10.10.2026)
  - aussage: >-
      Ein Bündel einer Herausgeberin aus dem Issuer, an das das Ergebnis der Signierstelle für genau diese Einreichung angehängt
      ist, wird vom Einlass des Kerns eingelassen; dasselbe Bündel ohne das Ergebnis wird abgewiesen.
    zustand: prüfbar
    pruefung:
      - tests/signierstelle-prozess.test.js "[Rückweg·Issuer] das Bündel aus dem Issuer mit dem Ergebnis der Signierstelle wird eingelassen"
      - tests/signierstelle-prozess.test.js "[Rückweg·Kommandozeile] modul-erzeugen hängt das Ergebnis der Signierstelle an ein fertiges Bündel"
    herkunft: Nachtrag 30.11.2026 zu U2-ADR-498
  - aussage: >-
      Der Issuer hängt den Vermerk nicht an, wenn das Ergebnis nicht signiert ist oder zu einem anderen Bündel gehört (andere
      Herausgeberin, anderer Schlüssel, anderer Inhalt), und nennt den Grund. Signatur und Kette prüft er nicht; ein angehängter
      Vermerk mit ungültiger Signatur wird vom Einlass des Kerns abgewiesen.
    zustand: prüfbar
    pruefung:
      - tests/signierstelle-prozess.test.js "[Rückweg·Issuer·Passung]"
      - tests/signierstelle-prozess.test.js "[Rückweg·Issuer·Signatur]"
    herkunft: Nachtrag 30.11.2026 zu U2-ADR-498
  - aussage: >-
      Ein Antrag der Fassung 1 bleibt prüfbar; eine umgeschriebene Fassung macht den Besitznachweis ungültig, eine unbekannte wird abgewiesen.
    zustand: prüfbar
    pruefung:
      - tests/publisher-form-versions.test.js "both versions give the lines of the vector and a valid proof"
      - tests/publisher-form-versions.test.js "rewriting the version alone makes the proof invalid"
      - tests/signierstelle-prozess.test.js "Datei und Eintrag aus verschiedenen Fassungen"
    herkunft: Nachtrag 23.12.2026 zu U2-ADR-498
  - aussage: >-
      Die Rechenregeln der Antragsdatei stehen nur in einer Quelle; der Bau setzt ihren Block Byte für Byte ins Studio ein und baut ohne ihn nicht.
    zustand: prüfbar
    pruefung:
      - tests/source-files.test.js "[Source files·Block]"
    herkunft: Nachtrag 24.12.2026 zu U2-ADR-498
```

---

*Vivodepot GmbH · Berlin · 10.10.2026*
