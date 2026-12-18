# Bedrohungsmodell

Stand: 16.12.2026. Gilt für die Anwendung (`vivodepot.html`), die Lese-App (`vivodepot-lesen.html`) und das
Download-Gateway, das die Anwendung ausliefert.

Aufgenommen ist eine Bedrohung, sobald ihre Gegenmaßnahme umgesetzt ist und eine Probe sie hält. Jede Zeile nennt
die Probe; `tests/bedrohungsmodell-verweise.test.js` prüft, dass jede genannte Probe in diesem Repository existiert
und die genannte Kennung trägt. Die Proben des Gateways liegen in seinem eigenen Repository und sind mit „Gateway:“
gekennzeichnet.

Gegliedert ist nach STRIDE: **S**poofing (Vortäuschen einer Herkunft), **T**ampering (Verändern),
**R**epudiation (Abstreiten), **I**nformation Disclosure (Offenlegung), **D**enial of Service (Verhindern der
Nutzung), **E**levation of Privilege (Ausweiten von Rechten, hier vor allem das Ausführen fremden Codes).

## Aufbau und Vertrauensgrenzen

```
 Bürgerin ──(Passwort)──▶ Anwendung im Browser ◀──(Datei)── .vivodepot-Datei, Auszüge, Importe, Vorlagen, Module
                              │  kein Netzpfad für Inhalte (connect-src 'none')
                              ▼
                   Browser-Speicher (IndexedDB, verschlüsselt)

 Browser ──(HTTPS)──▶ Gateway (Cloudflare Worker) ──▶ signierte Rezepte ──▶ ausgelieferte Anwendung
                          ▲
            Bestellweg: Zahlungs-Webhook, Bestellmail (DKIM)
```

- **Grenze 1 — Datei:** Alles, was als Datei in die Anwendung kommt, gilt als fremd: auch ein Auszug, den eine
  vertraute Person geschickt hat, und ein Modul, das in einer Depotdatei mitreist.
- **Grenze 2 — Auslieferung:** Die Anwendung selbst erreicht die Bürgerin über das Gateway oder als Datei. Ihre
  Echtheit hängt an der Signaturkette und an der veröffentlichten Prüfsumme (`SECURITY.md` §2, §8).
- **Grenze 3 — Gateway nach außen:** Webhooks, Mails und Download-Links kommen aus dem offenen Netz.
- **Grenze 4 — Ablage für Links:** Auf Wunsch der Person nimmt die Ablage für Links (`share.vivodepot.de`, betrieben
  von der Vivodepot GmbH) einen Auszug entgegen, nach SMART Health Links im Browser verschlüsselt. Der Schlüssel
  steht im Fragment des Links und erreicht den Server nicht. Betrieb und eigene Content-Security-Policy der Ablage
  beschreibt U2-ADR-183.

Kein Server sieht Depotdaten im Klartext: Sie verlassen das Gerät als Datei, die die Bürgerin selbst weitergibt, oder
verschlüsselt über die Ablage für Links (Grenze 4) oder über die Pod-Brücke in einen Solid-Pod der Person (`pod/`). Gehostet holt ein Service Worker die Anwendung und ihre
Aktualisierungen von der eigenen Herkunft, dazu die Vorabkonfiguration (`vorabkonfiguration.js`); für den
Versions-Check holt er eine signierte Fassungsdatei von der Adresse, die die Bau-Region des Produkts nennt (https, ohne
Anmeldedaten, höchstens 4 KiB). Keiner dieser Abrufe sendet Depotdaten. Nachzusehen in der Content-Security-Policy im Kopf von `vivodepot.html`
(`connect-src 'none'`), in `sw.js` und in der Probe `tests/konformitaet/offline-garantie.mjs`.

## Anwendung (`vivodepot.html`)

| | Bedrohung | Gegenmaßnahme | Probe |
|---|---|---|---|
| S | Eine gefälschte Vorlage gibt sich als geprüft aus | Vorlagen reisen als signiertes JWS, geprüft gegen den Schlüssel im Zertifikat | `tests/trust-1b-template-signatur.test.js` · `1B-2 Negativ` |
| S | Ein eingehender Nachweis mit gekippter Signatur oder `alg:none` wird übernommen | Eingehende Verifikation; abgelehnt, ohne Claims zu übernehmen | `tests/sicherheit-block-c.test.js` · `C-Negativ-1` · `C-Negativ-2` |
| T | Eine veränderte Depotdatei wird unbemerkt geöffnet | AES-256-GCM authentifiziert jeden Block; ein veränderter Block entschlüsselt nicht. Belegt am Verfahren mit NIST-Testvektoren | `tests/konformitaet/krypto-vektoren.mjs` · `5.2-A-10` |
| T | Eine Depotdatei mit verändertem Chiffrat wird geöffnet | Das Öffnen (`depotLaden`) weist sie am GCM-Authentisierungstag ab | `tests/adr-124-huelle-umpacken-zug2.test.js` · `eine manipulierte entpackte Datei wird abgewiesen (GCM-Auth-Tag)` |
| T | Die Krypto-Bausteine werden beim Weiterbau unbemerkt verändert | Der Krypto-Block ist byte-gleich an eine gepinnte Datei gebunden | `tests/vdcrypto-block-integritaet.test.js` · `[Klasse-A]` |
| T | Die ausgelieferte HTML-Datei wurde unterwegs verändert | Veröffentlichte SHA-256-Prüfsumme, erzeugt statt von Hand gepflegt; Prüfwege in `SECURITY.md` §2 | `tests/build-dateipruefsumme.test.js` · `[Dateiprüfsumme]` |
| I | Depotinhalt geht über das Netz hinaus | CSP `connect-src 'none'`; im eigenen Code der Anwendung kein `fetch`, `XMLHttpRequest`, WebSocket oder Beacon (statisch geprüft), eingebettete Bibliotheken (jsPDF, pdf.js) enthalten Netzcode, den die CSP sperrt; im Browserlauf keine Anfrage an eine fremde Adresse. Der Service Worker holt Anwendung und Vorabkonfiguration von der eigenen Herkunft und für den Versions-Check eine signierte Fassungsdatei; keiner dieser Abrufe sendet Depotdaten | `tests/konformitaet/offline-garantie.mjs` · `[G11-CSP]` · `[G11-Netzcode]` · `[B] NULL externe HTTP/S-Requests über den GESAMTEN Ablauf` |
| I | Ein Auszug in der Ablage für Links wird beim Betreiber lesbar | Der Auszug wird im Browser verschlüsselt; der Schlüssel steht nur im Fragment des Links, das ein Browser nie mitschickt | `tests/shl-link-abholseite.test.js` · `[Link·Präfix·Schlüssel] der Schlüssel steht nur nach dem #` |
| I | Klartext liegt unverschlüsselt im Browser-Speicher | Kein Klartext-Cache, auch nicht für Notfallfelder: die Inhalte liegen nur mit AES-256-GCM verschlüsselt im Umschlag; unverschlüsselt stehen nur die Angaben aus `SECURITY.md` §6.6, daneben die Zeitmarke | `tests/krypto-verbote.test.js` · `u2-078-kein-passwortloser-stufe1-cache` |
| I | Ein abgeleiteter Schlüssel wird aus dem Browser exportiert | Schlüssel sind nicht exportierbar (`extractable: false`); die eine benannte Ausnahme steht in `SECURITY.md` §9 | `tests/wiederherstellungs-code.test.js` · `ausgepackt wird ein HKDF-Schlüssel, nicht exportierbar` |
| I | Ein Weg beim Anbieter öffnet Depots ohne die Halterin | Der Depotschlüssel entsteht nur aus dem Passwort oder aus dem Wiederherstellungs-Code, den die Halterin selbst hält und abwählen kann; einen Master-, Recovery- oder Escrow-Weg beim Anbieter gibt es nicht | `tests/konformitaet/kein-master-key.mjs` · `[G12-Einziger-Setzer]` · `[G13-Bekannte-Wege]` |
| I | Ein schwaches Passwort wird ohne Rückmeldung angenommen | Stärke-Rückmeldung beim Anlegen | `tests/sicherheit-block-b.test.js` · `B-Negativ-1` |
| I | Die Schlüsselableitung wird an einer Stelle unbemerkt schwächer | Eine gebundene PBKDF2-Iterationszahl im gepinnten Krypto-Block des Kerns; das Prüfprogramm `tools/format-pruefen.js` liest sie von dort, ohne eigenes Literal | `tests/format-spezifikation-kern.test.js` · `[Format·Parameter] die Krypto-Parameter des Programms sind die des Kerns` |
| I | Ein im Hintergrund liegengelassenes, geöffnetes Depot bleibt lesbar | Nach 30 Minuten im Hintergrund wird der Speicher geräumt, sofern keine ungesicherten Änderungen offen sind | `tests/e2e/hintergrund-wipe-bildschirm.spec.js` · `[U2-ADR-184] nach dem Hintergrund-Wipe steht nirgends im Dokument mehr ein personenbezogener Wert` |
| I | Ein Dateiname verrät, wessen Daten darin liegen | Erzeugte Dateinamen tragen keine Personennamen, außer Namen, die die Bürgerin selbst vergeben hat (Speichername, Beschriftung eigener Dokumente) | `tests/dateiname-ohne-person.test.js` |
| I | Eine Antwort an eine Stelle wird mit einem kurzen Einmalpasswort verschlüsselt, das sich leicht erraten lässt | Unter 16 Zeichen sagt die Anwendung vor dem Verschlüsseln, dass es sich leichter erraten lässt, und fragt nach; das Anfrage-Format verlangt mindestens 16 Zeichen | `tests/antwort-einmalpasswort-mindestlaenge.test.js` · `[Einmalpasswort · Hinweis]` · `[Einmalpasswort · Rot-Beweis]` |
| E | Ein Modul, das in einer Depotdatei mitreist, ändert ohne Zutun der Person, was die Anwendung tut | Es wirkt erst nach ausdrücklicher Wahl der Person in dieser Sitzung; bis dahin steht es zur Wahl. Das gilt auch für ein Modul in einem Sub-Depot. Ohne Wahl wirken Module, die mit der Anwendung ausgeliefert wurden, deren Beleg beim Öffnen nachgeprüft ist, die zur Vorabkonfiguration gehören oder die einem eingebauten, signierten Textsatz gleichen | `tests/wahl-sub-depot-betreten.test.js` · `[Wahl·Sub-Depot]` |
| E | Ein nicht gewähltes Modul wird beim Betreten eines Sub-Depots oder beim Einlesen einer Bündel-Liste still wirksam | Die Wahl hält an beiden Stellen | `tests/wahl-heben-klasse.test.js` · `[Wahl·Bündel-Liste·Rot-Beweis]` · `[Wahl·Sub-Depot·Rot-Beweis]` |
| E | Die Anwendung wird in einem fremden Rahmen eingebettet und bedient (Clickjacking) | Die Auslieferung setzt `frame-ancestors 'none'` und `X-Frame-Options: DENY`; dazu bleibt der Inhalt verborgen, bis ein Skript feststellt, dass die Seite das oberste Fenster ist | Gateway: `tests/schutz-kopfzeilen.test.js` · `[Schutz-Kopfzeilen·Rahmen]` |
| E | Ein eingeschleustes Skript im Dokument oder ein Inline-Handler wird ausgeführt | Die CSP lässt Inline-Skript nur über den SHA-256-Hash jedes einzelnen Blocks zu, ohne `'unsafe-inline'` und ohne Inline-Handler; das gilt für jede Anwendung im Wurzelverzeichnis | `tests/inline-csp-ohne-unsafe-inline.test.js` · `script-src ohne unsafe-inline, jeder Inline-Block mit genau seinem Hash` · `[Inline-CSP·Rot-Beweis]` |
| E | Code aus einer Zeichenkette wird ausgeführt (`eval`, `new Function`) | Die CSP enthält kein `'unsafe-eval'`; der Browser verweigert solchen Code | `tests/d43-etappe6-csp.test.js` · `[D43-E6] CSP-Kern` |
| E | Ein neuer Weg, auf dem ein Wert als HTML in die Seite gelangt | Jede HTML-Senke steht mit Begründung in einer Grundlinie; eine neue ist rot | `tests/html-senken-grundlinie.test.js` · `[HTML-Senken]` · `[HTML-Senken·Rot-Beweis]` |
| E | Ein Wert aus einer Datei wird ohne Maskierung in HTML-Text verkettet | Jede solche Verkettung steht in einer Grundlinie; eine neue ohne Maskierung ist rot | `tests/textknoten-verkettung-waechter.test.js` · `[Textknoten]` · `[Textknoten·Rot-Beweis]` |
| E | Ein Wert aus einer Datei bricht aus einem HTML-Attribut aus | Attributwerte werden maskiert, beide Anführungszeichen eingeschlossen; die verbliebenen rohen Verkettungen stehen gezählt in einer Grundlinie, die nur sinken darf, eine neue ist rot | `tests/attribut-verkettung-waechter.test.js` · `[Attribut-Ratsche]` · `[Attribut-Ratsche·Rot-Beweis]` |
| E | Ein fremder Wert wird Ziel eines Links, eines Rahmens oder einer Navigation (etwa `javascript:`) | Jedes solche Ziel steht mit Grund in einer Grundlinie; ein neues ohne Schemaprüfung ist rot | `tests/verweisziel-senken-waechter.test.js` · `[Verweisziel]` · `[Verweisziel·Rot-Beweis]` |

## Lese-App (`vivodepot-lesen.html`)

| | Bedrohung | Gegenmaßnahme | Probe |
|---|---|---|---|
| E | Ein Feldname aus einer fremden, unverschlüsselten Datei bricht aus einem HTML-Attribut aus | `escapeHTML` maskiert auch Anführungszeichen | `tests/lese-escape-attribut-ausbruch.test.js` · `[Sicherheit] Ausbruch-Probe` |
| E | Eine Erweiterung, die in einer Depot-Datei mitkommt, ändert, was die Lese-App zeigt | Sie wirkt nur, wenn sie mit der Anwendung ausgeliefert wurde oder ihr Beleg beim Öffnen nachgeprüft ist; eine Zeile nennt die übrigen, ihre Bereiche stehen neutral in der Ansicht | `tests/lese-app-module-ohne-wahl.test.js` · `[Ohne-Wahl·Klasse]` · `[Ohne-Wahl·Klasse·Rot-Beweis]` |
| E | Einbettung in einen fremden Rahmen | wie in der Anwendung; die Werkzeug-Auslieferung, über die auch die Lese-App läuft, setzt dieselben Kopfzeilen | Gateway: `tests/werkzeug-hosts.test.js` · `[Werkzeug·Prüfsumme]` |
| E | Ein neuer Weg für einen Wert als HTML | wie in der Anwendung; die Grundlinie umfasst jede Anwendung im Wurzelverzeichnis | `tests/html-senken-grundlinie.test.js` · `[HTML-Senken]` |
| E | Ein Wert aus einer Datei wird ohne Maskierung in HTML-Text verkettet | wie in der Anwendung; der Wächter liest beide Dateien | `tests/textknoten-verkettung-waechter.test.js` · `[Textknoten]` |
| E | Ein fremder Wert wird Ziel eines Links oder einer Navigation | wie in der Anwendung; der Wächter liest beide Dateien | `tests/verweisziel-senken-waechter.test.js` · `[Verweisziel]` |

## Gateway

Das Gateway ist ein Cloudflare Worker. Es baut die Anwendung aus signierten Rezepten, liefert sie unter anderem unter
`privat-de.vivodepot.org` und `privat-en.vivodepot.org` aus, dazu Studio und Lese-App unter eigenen Adressen, und stellt
Download-Links für gekaufte Fassungen aus.
Es sieht keine Depotdaten. Die Hosts stehen im Gateway in `src/eigene-hosts.js`.

| | Bedrohung | Gegenmaßnahme | Probe |
|---|---|---|---|
| S | Ein Rezept mit fremder Signatur wird ausgeliefert | Signaturkette Anker → Ausgabestelle → Rezept; ohne gültige Kette wird nichts gebaut | Gateway: `tests/rezept-kette.test.js` · `[Rezept·Kette·Rot-Beweis — DER ERSTE]` |
| S | Ein gefälschter Zahlungs-Webhook löst einen Download-Link aus | HMAC-Prüfung über `crypto.subtle.verify`, das in konstanter Zeit vergleicht; falsche Signatur → 401 | Gateway: `tests/bestellweg-worker.test.js` · `[Worker·Mollie·Rot-Beweis]` |
| S | Eine gefälschte Bestellmail | DKIM-Prüfung (RFC 6376, RFC 8463) | Gateway: `tests/bestellweg-dkim.test.js` · `[DKIM·Rot-Beweis]` |
| S | Ein gefälschter Einrichtungscode | Signierter Code; ohne oder mit falschem Code → 403 | Gateway: `tests/einrichtungscode.test.js` · `[Einrichtungscode·Rot-Beweis]` |
| T | Ein Rezept wird nach der Signatur verändert | Die Prüfsumme des Rezepts ist Teil der Signatur | Gateway: `tests/rezept-kette.test.js` · `[Rezept·Kette·Rot-Beweis]` |
| I | Ein Download-Link geht an eine fremde Adresse | Ausgeliefert wird nur, wenn Zahlung und DKIM-geprüfte Bestellmail zusammenpassen, und an die Adresse aus dieser Mail | Gateway: `tests/bestellweg-zusammenfuehrung.test.js` · `[Bestellweg]` · `[H1·Rot-Beweis]` |
| D | Ein Link wird öfter benutzt als vorgesehen, auch gleichzeitig | Atomarer Zähler in einem Durable Object; fällt es aus, gilt ein Zähler im KV-Speicher mit Toleranzfenster | Gateway: `tests/zaehler-durable-object.test.js` · `[Zähler·workerd]` |
| D | Ein abgelaufener Link wird weiter benutzt | Verfall im signierten Token | Gateway: `tests/dl-route-dynamischer-bau.test.js` · `[dl·Verfall·Rot-Beweis]` |

## Außerhalb des Schutzes, öffentlich benannt

Diese Grenzen gelten für jede Anwendung dieser Bauart. Sie stehen dort, wo sie begründet sind:

- **Verlorenes Passwort:** Ohne Passwort und ohne Wiederherstellungs-Code ist das Depot für niemanden mehr zu öffnen,
  auch nicht für Vivodepot (`FAQ.md`, „Was passiert, wenn ich mein Passwort vergesse?“).
- **Ein befallenes Gerät oder eine manipulierte Browser-Erweiterung:** Der Schutz hängt am Passwort und am Gerät
  (`SECURITY.md` §6.7).
- **Speicherreste im Arbeitsspeicher:** keine kryptographische Garantie (`SECURITY.md` §6.5).
- **Manipulation der HTML-Datei vor der ersten Prüfung:** gemildert über die Prüfwege (`SECURITY.md` §6.1).
- **`frame-ancestors`:** In einem `<meta>`-Element wirkt die Direktive nicht (`tests/d43-etappe6-csp.test.js`, Nachtrag
  vom 14.12.2026). Den Schutz gegen fremde Rahmen tragen die Kopfzeilen der Auslieferung und das Skript aus der Zeile zu
  Clickjacking; wer die Datei selbst ausliefert, hat nur das Skript.

## Wie geprüft wird

- **Statische Prüfung:** eigene Wächter mit Grundlinie und Rot-Beweis. Sie lesen die Anwendungen selbst und
  stehen hinter der CSP als zweite Linie:
  HTML-Senken (`tools/lib/html-senken.js`), Textknoten (`tools/textknoten-verkettung-pruefen.js`), Attribute
  (`tools/attribut-verkettung-pruefen.js`), Verweisziele (`tools/verweisziel-senken-pruefen.js`). Die Proben stehen
  in den Tabellen oben. Template-Literale erfassen die Wächter für Textknoten und Attribute nicht; das steht in ihren
  Köpfen.
- **Kryptographie:** Standard-Testvektoren (NIST CAVP, Wycheproof, RFC 5869) in `tests/konformitaet/`, Verzeichnis
  `tests/konformitaet/vectors/`.
- **Externe Prüfung:** noch keine; der Stand steht in `docs/pruefebene.md`.
