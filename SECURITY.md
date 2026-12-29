# Vivodepot · Sicherheit

**Verantwortliche Stelle:** Vivodepot GmbH, Berlin
**Anschluss:** ADR-085 mit Nachtrag vom 23.05.2026, ADR-098 (Lese-App)
**English:** [SECURITY_en.md](SECURITY_en.md) übersetzt die Kernabschnitte; verbindlich ist diese deutsche Fassung.

---

## Vorbemerkung

Dieses Dokument trägt die für Vivodepot v1.0 verbindlichen Sicherheits-Anker: Schlüssel-Information der Vivodepot Trust-Authority, Geltungsdauer, Verifikations-Pfade, Schwachstellen-Meldepfad. Es ist verbindlich für jede sicherheitsrelevante Aussage gegenüber Pilotpartnern und Bürgern.

Wer das Repository als Bürger, Pilotpartner, Rechtsberaterin oder Sicherheits-Auditor öffnet, findet hier die zentralen Sicherheits-Aussagen. Bei Konflikt zwischen Aussagen in diesem Dokument und Aussagen in einer ADR gilt: die ADR ist für Architektur-Entscheidungen verbindlich; dieses Dokument trägt die operativen Sicherheits-Anker und ist verbindlich für Schlüssel-Information und Meldepfade.

---

## 1 · Öffentlicher Schlüssel der Trust-Authority

Mit dem privaten Schlüssel der Vivodepot Trust-Authority werden die Zertifikate signiert, direkt oder über eine Zwischenstufe (Ausgabestelle, Prüfstelle oder Institution), auf denen alle Vivodepot-zertifizierten Templates und Anbieter-Konfigurationen (White-Label-Bereich) beruhen. Die Templates selbst signiert der Anbieter mit dem Schlüssel aus seinem Zertifikat, die Standardvorlagen signiert Vivodepot mit einem eigenen Vorlagenschlüssel (Abschnitt 6.4). Der Weg: Studio (Signatur des Templates) → VC-Issuer oder Zwischenstufe (Zertifikat) → Bürger-App (Prüfung gegen den öffentlichen Schlüssel).

**Algorithmus:** Ed25519. Der Anker-Satz der Anwendung (`ANKER_SATZ`) führt in dieser Fassung nur diesen Anker. ES256 (ECDSA P-256) ist kein Rückfall für den Anker. Unter dem Anker prüft die Anwendung ES256 neben Ed25519 für jeden P-256-Schlüssel aus einem Zertifikat (Zwischenstufen, Templates der Anbieter). ES256 tragen heute die Fassungsdatei aus der Secure Enclave und der Prüfvermerk der Signierstelle, dieser zusammen mit ML-DSA-65. Weitere Anker entstehen in einer Schlüsselzeremonie: ein Anker-Paar aus Ed25519 und ML-DSA-65, unter dem das Zertifikat der Signierstelle doppelt signiert ist (U2-ADR-486, Nachtrag 02.12.2026; U2-ADR-498), und ein ES256-Anker für künftige Rollen im EUDI-Rahmen (U2-ADR-486, Punkt 3).

**Schlüssel-Identifier (`kid`):** `vivodepot-trust-authority-v2-22082026` *(Code-Quelle: `vivodepot.html` Konstante `TRUST_AUTHORITY_PUBLIC_JWK`, Feld `kid`. Anker-Rotation 23.08.2026 — der vorige Anker `vivodepot-trust-authority-v1-11052026` galt als kompromittiert und wurde ersetzt.)*

**Fingerprint (RFC-7638 JWK-Thumbprint, base64url):** `5gB8k3ITpqvDwldkESy9vewQU03F6ddv8UHx3bOAVOs` *(SHA-256 über die kanonisch sortierten Pflicht-Member des öffentlichen Schlüssels; im Code als Anbieter-Identifier verwendet, reproduzierbar über die App-Funktion `_jwkThumbprint(TRUST_AUTHORITY_PUBLIC_JWK)`.)*

**Geltungsdauer:** Der Trust-Authority-Anker ist die Vertrauens-Wurzel und trägt selbst kein Ablaufdatum; er ist über seine Schlüssel-Version identifiziert (`kid: vivodepot-trust-authority-v2-22082026`, erzeugt 22.08.2026). Zeitlich begrenzt sind die von ihm **autorisierten Zertifikate**, nicht die Wurzel: externe Anbieter-Zertifikate 18 Monate (Abschnitt 3), eingebettete amtliche Zertifikate 120 Monate (BMJ/BzgA, gültig bis 23.08.2036), das Ausgabestellen-Zertifikat der Zwischenstufe (U2-ADR-172; `ABLAUF_MONATE_AUSGABESTELLE` in `vivodepot-vc-issuer.html`) 12 Monate. Eine Anker-Rotation erfolgt durch Neuausgabe unter einer neuen Schlüssel-Version in einem neuen Release (Mechanik in Abschnitt 3).

**Schlüssel-Generierung:** offline, durch Vivodepot-Operatorin, in Cold-Storage gehalten.

**Verwendungs-Pfad:** zur Prüfung eingebettet in die Bürger-App, die Lese-App und das Studio, im Studio für das Zertifikat der Stelle (U2-ADR-501, Punkt 33); der VC-Issuer trägt ihn als den öffentlichen Schlüssel, den er in die Zertifikate für Vivodepots eigene Module schreibt. Den zugehörigen privaten Schlüssel laden nur die Werkzeuge der Ausstellung: der VC-Issuer, der Schlüssel-Teiler und die Zertifikats-Ausstellung über die Kommandozeile; liegt er als Schlüsseldatei vor, öffnet sie auch das Werkzeug zum Ändern der Passphrase. Aufbewahrt wird er offline.

---

## 2 · Prüfwege über mehrere Quellen

Die Authentizität des Trust-Authority-Schlüssels kann an mehreren, voneinander unabhängigen Stellen verifiziert werden. Wer den in der Vivodepot-Datei eingebetteten Public-Key gegen den hier publizierten Fingerprint quervergleicht, hat eine starke Garantie, dass die Datei nicht manipuliert wurde.

### 2.1 Repository

Diese `SECURITY.md` trägt den Fingerprint (Abschnitt 1). Wer ihn gegen den in der Vivodepot-Datei eingebetteten Schlüssel hält, prüft beide gegeneinander. Fassungen im öffentlichen Repository tragen den annotierten Tag `v1.0.<Fassung>`; nicht jede ausgelieferte Fassung hat einen (Abgleich: `git tag` gegen die Abschnitte im `CHANGELOG.md`). Jeder Tag ab v1.0.857 ist SSH-signiert, ältere nicht. Welche ausgelieferte Datei zu welcher Fassung gehört, belegt ihr SHA-256 in Abschnitt 8.

Den Schlüssel, gegen den die Signatur geprüft wird, veröffentlicht Vivodepot unter
`https://vivodepot.de/.well-known/vivodepot-allowed-signers`; in diesem Repository liegt er nicht. Sein Fingerabdruck ist
`SHA256:kLmBzq4m0aSBeHIw4cfkQOu4GS3fl+KqjXcAd8qYBxk` (ED25519). Prüfen, mit `curl` und `git`:

```bash
curl -s https://vivodepot.de/.well-known/vivodepot-allowed-signers > allowed_signers
git -c gpg.ssh.allowedSignersFile=allowed_signers tag -v v1.0.857
```

Die Ausgabe enthält `Good "git" signature for dev@vivodepot.de with ED25519 key
SHA256:kLmBzq4m0aSBeHIw4cfkQOu4GS3fl+KqjXcAd8qYBxk`, und `git` endet mit Status 0. Steht dort ein anderer Fingerabdruck,
oder fehlt `for dev@vivodepot.de` (Meldung `No principal matched`), stammt die Signatur nicht vom Release-Schlüssel.

Wechselt der Release-Schlüssel, nennt dieser Abschnitt je Schlüssel, für welche Fassungen er gilt („gilt ab v1.0.<n>“,
„bis v1.0.<m>“), und die Liste unter `.well-known` trägt dazu `valid-after` und `valid-before`. `git tag -v` prüft diese
Gültigkeit am Datum im Tag (ab git 2.35 und OpenSSH 8.9); dieses Datum setzt, wer signiert. Vor jedem Tag prüft
Vivodepot zusätzlich, dass für die Fassung genau dieser Schlüssel gilt. Geht ein Schlüssel verloren, wird er widerrufen;
`valid-before` allein schützt dann nicht.

Wie Fassungen erscheinen und wie lange sie unterstützt werden, steht in [`docs/release-planung.md`](docs/release-planung.md).

### 2.2 Prüfsummen je Fassung

Die Prüfsummen der ausgelieferten Fassungen stehen in [Abschnitt 8](#8--fingerabdruck-je-fassung) dieser Datei, vollständig seit v1.0.1047; einzelnen älteren Fassungen fehlen die Zeilen. Ein heruntergeladenes Produkt prüft man gegen seine Zeile dort.
Aus dem Quelltext nachrechnen lässt sich die Zeile „kern“, die gemeinsame Programmdatei der Fassung (ab v937, für v933 nachgetragen); der Prüfweg steht in [Abschnitt 8](#8--fingerabdruck-je-fassung).
Nachgerechnet wird am öffentlichen Tag der Fassung; nicht jede ausgelieferte Fassung hat einen.
Die Produkte selbst lassen sich aus dem öffentlichen Repository nicht byte-gleich nachbauen: Vivodepots eigene Vorlagen gehören nicht dazu, der Bau setzt erfundene Ersatzvorlagen ein ([`DEVELOPING.md`](DEVELOPING.md), „The scaffold and the product“).

### 2.3 Handelsregister-Bezug

Die Vivodepot GmbH ist beim Amtsgericht Charlottenburg (Berlin) unter **HRB 289273 B** eingetragen. Das ist kein Fingerprint-Verifikations-Pfad im Sinne von 2.1/2.2 — das Handelsregister publiziert keine kryptographischen Prüfsummen. Es ist eine davon unabhängige Instanz für eine andere Frage: dass hinter diesem Schlüssel eine real existierende, eingetragene juristische Person steht, prüfbar unabhängig davon, ob Vivodepots eigene Infrastruktur (Repository, Homepage) kompromittiert ist. Die Eintragung ist über das öffentliche Unternehmensregister (`https://www.unternehmensregister.de`) einsehbar.

### 2.4 Abweichender Fingerabdruck

Wer Templates oder Anbieter-Konfigurationen sieht, die mit einem Schlüssel signiert wurden, der nicht zu diesem Fingerprint passt, meldet das an die Schwachstellen-Meldestelle (Abschnitt 4). Eine abweichende Signatur kann auf eine kompromittierte Vivodepot-Datei oder einen kompromittierten Anbieter hinweisen — beides ist sicherheits-kritisch.

---

## 3 · Schlüssel-Rotation und künftige Versionen

### 3.1 Geplante Rotation

Eine geplante Rotation des Trust-Authority-Schlüssels wird über eine SECURITY.md-Veröffentlichung mit neuer Fingerprint-Zeile angekündigt. Eine Übergangs-Spur enthält:

— Datum der Rotation
— Neuer Public-Key-Fingerprint
— Alter Public-Key-Fingerprint (bleibt als historischer Anker verifizierbar)
— Zeitraum, in dem alte und neue Schlüssel parallel akzeptiert werden (typischerweise 6 Monate)
— Signatur-Übergangs-Beleg: ein mit dem alten Schlüssel signiertes Statement, das den neuen Schlüssel autorisiert

### 3.2 Außerordentliche Rotation bei Schlüssel-Kompromittierung

Wenn der Trust-Authority-Privat-Schlüssel kompromittiert wird, ist eine Schlüssel-Rotation strukturell **nicht über die App selbst lösbar**. Der Public-Key ist in jeder ausgelieferten Vivodepot-Datei eingebettet; eine App-interne Schlüssel-Rotation wäre nur über eine Online-Verbindung möglich, die Vivodepot architektonisch ausschließt.

Die Mitigation läuft über die Verifikations-Pfade aus Abschnitt 2: Die Vivodepot GmbH veröffentlicht die Kompromittierung über Repository, Homepage und PGP-Signatur, und bittet die Anwender, eine neue Vivodepot-Version zu laden. Bürger und Pilotpartner, die ihre Vivodepot-Version nicht aktualisieren, bleiben verwundbar bis zur Aktualisierung.

Die zeitlich begrenzte Anbieter-Zertifikat-Geltungsdauer (18 Monate, U2-ADR-038) ist eine zusätzliche Mitigation: ein kompromittiertes Anbieter-Zertifikat verfällt spätestens nach 18 Monaten von selbst.

---

## 4 · Schwachstellen-Meldepfad

Schwachstellen werden an folgende Stelle gemeldet:

— **E-Mail:** `security@vivodepot.de`
— **PGP-Schlüssel:** Datei `docs/security/pgp-pubkey.asc` (Fingerprint: `30FB 9B42 7F12 095D 317B 4485 F527 3B32 959A 7D42`)
— **Reaktions-Zeit:** Eingangsbestätigung innerhalb von 2 Werktagen. Eine begründete erste Einschätzung innerhalb von 10 Werktagen.
— **Offenlegungs-Politik:** Coordinated Disclosure. Veröffentlichung der Schwachstelle nach Bereitstellung einer Mitigation, in Abstimmung mit der meldenden Person. Bei kritischer Schwachstelle ohne Mitigation: Veröffentlichung mit Warnung an Pilotpartner spätestens 90 Tage nach Meldung.

### 4.1 Meldefähige Schwachstellen

— Manipulationen der Vivodepot-Datei, die zu fremden Trust-Authority-Schlüsseln führen
— Unerwartete Verhaltens-Abweichungen in der Krypto-Schicht (etwa: Entschlüsselungs-Erfolge bei manipulierten Headern, JWS-Signaturen, die fälschlich akzeptiert werden)
— Schwächen in der Schlüssel-Verwaltung (etwa: extrahierbare Schlüssel, die in der Architektur als `extractable: false` markiert sind)
— Lecks im Zugang der Vertrauensperson mit zweitem Passwort
— Übergabe-Datei-Schwachstellen, die zu unerwarteten Daten-Lecks bei der Empfänger-Institution führen
— SBOM-Inkonsistenzen, die auf eine nicht-deklarierte Dritt-Bibliothek hinweisen

### 4.2 Abgrenzung

Allgemeine UX-Mängel, Feature-Wünsche, Dokumentations-Verbesserungen werden im Repository als reguläre Issues geführt, nicht über den Schwachstellen-Pfad.

---

## 5 · Cyber Resilience Act

Für Vivodepot als Hersteller zählen **zwei** Anwendungsdaten des Cyber Resilience Act (Regulation EU 2024/2847, Art. 71 Abs. 2; das dritte, 11.06.2026, gilt für Kapitel IV, die Notifizierung der Konformitätsbewertungsstellen):

- **11.09.2026 — Meldepflicht** (CRA Art. 14): die Vivodepot GmbH meldet aktiv ausgenutzte
  Schwachstellen und schwerwiegende Sicherheitsvorfälle mit Auswirkung auf das Produkt über die
  einheitliche Meldeplattform der ENISA an CERT-Bund im BSI als koordinierendes CSIRT: eine
  Frühwarnung binnen 24 Stunden nach Kenntnis, eine Meldung binnen 72 Stunden, einen
  Abschlussbericht spätestens 14 Tage, nachdem eine Korrektur- oder Risikominderungsmaßnahme
  zur Verfügung steht (bei einem schwerwiegenden Vorfall innerhalb eines Monats nach der
  Meldung). Die betroffenen Nutzer werden informiert (Art. 14 Abs. 8). Den Ablauf regelt ein
  interner Meldeprozess.
- **11.12.2027 — Vollständige Konformitätspflicht**: Als Maßstab legen wir die Pflichten eines
  wichtigen Produkts der Klasse I an; die rechtliche Einstufung ist davon getrennt. Vorgesehen ist
  die Konformitätsbewertung nach Modul A, sofern harmonisierte Normen, deren Fundstellen im
  Amtsblatt veröffentlicht sind, die grundlegenden Cybersicherheitsanforderungen aus Anhang I
  abdecken und vollständig angewandt werden (Art. 27 Abs. 1, Art. 32 Abs. 2); andernfalls durch
  eine notifizierte Stelle (Module B und C oder H, Art. 32 Abs. 2).
  Die CE-Kennzeichnung und die Konformitätserklärung ergänzt ein eigenes Dokument vor diesem Datum.

Diese `SECURITY.md` ist die strukturelle Vorbereitung der CRA-Schwachstellen-Annahme-Pflicht
(CRA Art. 13 ff.) — der Meldeprozess selbst steht in einem internen Runbook, nicht hier.

Die SBOM (`vivodepot.sbom.cdx.json`, CycloneDX-Format) ist bereits CRA-vorbereitet und wird bei
jedem Release aktualisiert. Sie nennt auch weitere Träger einer Komponente (Eigenschaft
`vivodepot:zusaetzlicher-traeger`, heute das Studio mit seiner byte-gleichen Kopie der
QR-Bibliothek).

**Unterstützungszeitraum.** Jede Fassung von Vivodepot erhält mindestens fünf Jahre
Sicherheitsaktualisierungen ab dem Tag, an dem sie herauskommt; jede Aktualisierung bleibt danach
mindestens zehn Jahre abrufbar. Da die Anwendung offline arbeitet, ohne Dienst auskommt und unter
EUPL-1.2 steht, bleiben Depot-Dateien auch nach dem Ende der Unterstützung lesbar und exportierbar,
und die Anwendung darf von Dritten weitergeführt werden. Einzelheiten:
`docs/cra/supportzeitraum-und-eol.md`.

---

## 6 · Strukturelle Restrisiken

Vivodepot ist eine Single-File-Offline-Browser-Anwendung. Einige Risiken sind in dieser Anwendungsklasse strukturell nicht durch Code-Änderung lösbar. Sie werden hier explizit benannt.

### 6.1 Manipulation in der Lieferkette

Browser haben keine native Code-Signing-Validierung für HTML. Wenn die `vivodepot.html` zwischen Distribution und Bürger-Einsatz manipuliert wird (kompromittierte Webseite, manipulierter Stick im Vertriebsweg, manipulierte Mail-Anlage), kann ein Angreifer den eingebetteten Trust-Authority-Pubkey austauschen. Mitigation läuft über die Verifikations-Pfade aus Abschnitt 2 (Hash-Vergleich, Multi-Quellen-Verteilung, Pilot-IT-Verifikation der Charge) plus diese SECURITY.md selbst — wer den Fingerprint hier prüft, hat einen Anker außerhalb der Datei.

### 6.2 Schlüssel-Rotation bei Kompromittierung

Siehe Abschnitt 3.2.

### 6.3 Passwortstärke bei der Einrichtung

Hart geprüft wird beim Setzen eines eigenen Passworts die Mindestlänge von 12 Zeichen (`PW_MIN_EIGEN`, `pwGrundFehler`). Ein Depot mit kürzerem Passwort aus einer früheren Fassung öffnet weiter. Die Stärke-Anzeige darunter ist ein Hinweis und blockiert nichts (`passwortStaerke`): Unter 12 Zeichen zeigt sie „schwach“; darüber misst sie Länge und Zeichenklassen, „stark“ gilt ein eigenes Passwort erst ab 16 Zeichen mit mindestens drei Zeichenarten. Eine kurze Liste verbreiteter Passwörter, reine Ziffernfolgen und ein wiederholtes einzelnes Zeichen stuft sie immer als schwach ein. Ein Passwort aus sechs Wörtern der Wortliste, wie es der Vorschlag bildet, gilt als stark (U2-ADR-463; Probe `tests/passwort-nfc-klasse.test.js` · `[Passwort·Stärke offline]`). Eine Stärke-Schätzung wie zxcvbn ist nicht eingebettet. Das bleibt ein Restrisiko: Ein selbst gewähltes Passwort aus häufigen Wörtern, das nicht auf der Liste steht, erkennt die Anzeige nicht als schwach.

### 6.4 Signatur der Standardvorlagen

Die vier Vivodepot-Standard-Templates (Patientenverfügung, Betreuungsverfügung, Vorsorgevollmacht, Organspende) sind **mit einem eigenen Vorlagenschlüssel von Vivodepot signiert**, nicht mit dem Schlüssel der Trust-Authority (U2-ADR-040), und tragen jeweils eine eingebettete Signatur. Vivodepot gibt die Muster unverändert wieder; die Stellen, die sie herausgeben, sind an der Signatur nicht beteiligt. Den öffentlichen Teil des Vorlagenschlüssels tragen zwei Zertifikate, die die Trust-Authority ausgestellt hat, je eines für das Bundesministerium der Justiz (heute Bundesministerium der Justiz und für Verbraucherschutz, BMJV) und für die Bundeszentrale für gesundheitliche Aufklärung (heute Bundesinstitut für Öffentliche Gesundheit, BIÖG); beide sind eingebettet. Die Bürger-App prüft beim Laden zuerst das Zertifikat gegen den eingebetteten Anker (Fingerprint aus Abschnitt 1), dann die Vorlage gegen den Schlüssel im Zertifikat und gegen ihren Inhalt; nur gültig signierte Vorlagen werden als amtlich geführt. Ist allein das Zertifikat abgelaufen und stimmen Signatur und Inhalt, bleibt die Vorlage mit dem Hinweis „veraltet“ sichtbar; unsigniert, abweichend signiert oder mit widerrufenem Zertifikat wird sie **verworfen**.

### 6.5 Arbeitsspeicher in JavaScript

JavaScript-Engines (V8, SpiderMonkey) erstellen intern Kopien von Strings und halten sie im Heap. Explizites Überschreiben eines Passwort-Strings (`str = '\x00'.repeat(str.length)`) hat keine kryptographische Garantie: der Garbage-Collector kann die ursprüngliche Kopie noch eine unbestimmte Zeitspanne vorhalten, und `ArrayBuffer`/`Uint8Array`-Fills (`key.fill(0)`) wirken nicht rückwirkend auf bereits erzeugte String-Kopien.

**Speicher-Hygiene implementiert:**

— Kurze Passwort-Lebenszeiten: Die Anwendung verwendet das Passwort des eigenen Depots nur für den laufenden Vorgang (Öffnen, Anlegen, Passwortwechsel, Einrichten des Wiederherstellungs-Codes) und gibt danach ihre Variablen dafür auf. Wartet der Vorgang auf eine Eingabe, hält sie es so lange: beim Anlegen bis der Schritt zum Wiederherstellungs-Code abgeschlossen oder übersprungen ist, beim Öffnen bis zur Wahl zwischen dem Stand auf dem Gerät und dem der Datei, beim Passwortwechsel bis die neue Datei gespeichert ist. Bei einer einzeln geöffneten Teil-Depot-Datei gilt dasselbe für deren Passwort bis zum Ende der Bearbeitung. Der abgeleitete Sitzungsschlüssel bleibt, solange das Depot geöffnet ist.
— Verlassen der Seite räumt die Schlüssel: bei `pagehide` und nach einer Frist im Hintergrund verwirft `_hintergrundWipeVielleicht` den geöffneten Inhalt und die Sitzungsschlüssel (U2-ADR-103, Frist U2-ADR-184); nicht, solange ungespeicherte Änderungen offen sind oder das letzte Speichern fehlgeschlagen ist.
— Sensitive Operationen in isolierten Funktions-Scopes: `deriveKey()` und `decryptData()` sind eigenständige async-Funktionen; lokale Variablen gehen nach `return` aus dem Stack.

**Keine kryptographische Garantie:** Ein Angreifer mit physischem Speicher-Zugriff (RAM-Dump, Sleep-Image) kann trotzdem auf Reste stoßen.

**Mitigation für Bürgerinnen:** Browser-Tab nach Nutzung schließen. Bei besonders sensiblen Operationen (Erst-Setup, Passwort-Änderung) Browser-Tab danach neu starten.

### 6.6 Unverschlüsselte Angaben einer Depot-Datei

Die Depot-Datei beginnt mit einem Dateikopf, der Kennung `VIVODEPOT` und einem Byte für die Format-Version (U2-ADR-043,
`DATEI_MAGIC_PREFIX` in `vivodepot.html`). Danach folgt die Hülle. Unverschlüsselt stehen dort:

- **Angaben zum Entschlüsseln:** das Verfahren (`kryptoVersion`), das Salz der Schlüsselableitung (`pbkdf2`) und das Depot-Salz
  (`depotSalt`). In Dateien älterer Formate stehen hier zusätzlich Initialisierungsvektor und Chiffrat (`iv`, `ct`).
- **Die Kennung des Depots** (`depotUUID`).
- **Die Einheiten** (`einheiten`): je Einheit eine abgeleitete Adresse und die Länge, auf 1-KiB-Stufen aufgefüllt (U2-ADR-464). Der
  Inhalt jeder Einheit ist verschlüsselt.
- **Die Fächer** (`umschlagTabelle`): je Fach seine Kennung, die Parameter der Schlüsselableitung und die Schlüssel je Adresse,
  jeweils mit dem Anker- bzw. Fach-Schlüssel gewickelt; sichtbar ist damit auch die Zahl der Einträge. Bei einem Fach für einen
  Empfängerkreis steht dort zusätzlich der Fach-Schlüssel, mit dem Passwort des Empfängers verschlossen (`fachSchluessel`). Der
  Geheimteil jedes Fach-Eintrags (`geheim`) ist verschlüsselt.
- **Die Wiederherstellung** (`wiederherstellung`), wenn eingerichtet: Form, Salz und Initialisierungsvektor. Die Hülle selbst
  (`huelle`) ist verschlüsselt.
- **Die Stand-Marke** einer heruntergeladenen Datei (`stand_marke`, in älteren Dateien `gespeichert_am`), U2-ADR-464.
- **Die Art eines Teil-Depots** (`art: "sub"`), nur in einer Teil-Depot-Datei: steuert nur die Anzeige und ist wie jedes Feld außerhalb der Basismenge im Geheimteil gebunden.
- **Der Ortshinweis** (`angehoerigenOrt`), wenn die Halterin einen einträgt: Text, den sie selbst schreibt, damit eine Angehörige vor
  dem Passwort erfährt, wo ein zweites Passwort liegt (U2-ADR-062-Nachtrag). Jeder, der die Datei hat, kann ihn lesen, auch ohne
  diese Anwendung. Die Anwendung sagt das beim Eintragen und rät, ihn unpräzise zu halten.
- **Felder einer neueren Fassung**, wenn die Datei aus einer neueren Fassung stammt und diese Fassung sie nicht kennt: Sie werden
  unverändert zurückgeschrieben; eine Änderung erkennt die Anwendung beim Öffnen über die Klartext-Bindung (U2-ADR-156-Nachtrag
  Klartext-Bindung).

Fundstellen: `DATEI_MAGIC_PREFIX`, `UMSCHLAG_FELDER_BEKANNT` und `UMSCHLAG_FELDER_BASIS` in `vivodepot.html`; die Hülle entsteht in
`depotSerialisieren`. Weg zum Nachsehen: die Probe `tests/umschlag-klartext-ort-hinweis.test.js` hält jedes Feld der Hülle mit Grund
fest und prüft die geschriebene Hülle.

### 6.7 Befallenes Gerät, manipulierte Browser-Erweiterung

Die Anwendung läuft im Browser und kann nur schützen, was der Browser ihr überlässt. Schadsoftware auf dem Gerät und eine
Browser-Erweiterung mit Zugriff auf die Seite können mitlesen, was auf dem Bildschirm steht und was eingetippt wird, auch das
Passwort. Dagegen hilft keine Maßnahme in der Anwendung.

**Mitigation für Bürgerinnen:** Öffnen Sie das Depot nur auf einem Gerät, dem Sie vertrauen, und in einem Browser ohne
Erweiterungen, die auf alle Seiten zugreifen dürfen.

### 6.8 Warnhinweis beim Öffnen

Eine Warnung eines Mail-Programms, Browsers oder Betriebssystems beim Öffnen einer HTML-Datei sagt nichts darüber, ob die Datei
echt ist. Ob sie echt ist, zeigt der Vergleich des Fingerabdrucks (Abschnitt 2 und Abschnitt 8). Umgekehrt ist eine Datei,
die ohne Warnung aufgeht, damit nicht geprüft.

---

### 6.9 „Seite speichern“ und Sicherung

Sichern Sie Ihr Depot mit „Sicherungskopie erstellen“, nicht mit „Seite speichern“ des Browsers. Speichert ein Browser den
laufenden Stand der Seite, enthält diese Datei bei geöffnetem Depot Angaben daraus in lesbarer Form.

Die Anwendung erkennt eine solche Datei beim Öffnen: sie führt dann nichts aus, zeigt keine Angaben und nennt statt dessen
einen Hinweis. Die Angaben stehen trotzdem in der Datei und sind mit einem Texteditor lesbar; darum gehört sie gelöscht.

Seit v930 stehen die Werte in Eingabefeldern nicht mehr im Quelltext einer solchen Datei: in einem Chromium-Stand der
Seite, wie ihn `page.content()` und die MHTML-Erfassung von Chromium liefern, stehen sie weder als Attribut noch als Inhalt
eines Textfelds. Was die Anwendung als Text zeigt, steht weiter darin. Für „Seite speichern“ im Browser-Menü, für das
Format „Nur HTML“, für Safari und Firefox ist es nicht gemessen.

Weg zum Nachsehen: der Block `rahmen-schutz` im Kopf von `vivodepot.html` setzt beim Start die Marke `data-vd-lauf`; die
Proben `tests/mit-modul/rahmen-schutz-ohne-header.test.js` und `tests/e2e/gesicherte-kopie.spec.js` halten das Verhalten; für die
Eingabefelder die Fälle `[Gesicherte Kopie·Datei]`, `[Gesicherte Kopie·Klasse]` mit Rot-Beweis, `[Gesicherte Kopie·Dokument]`
und `[Gesicherte Kopie·Chromium]` in derselben Datei.

## 7 · Geltungs- und Verbindlichkeits-Hinweis

Dieses Dokument ist verbindlich für die in Vivodepot v1.0 ausgelieferten Anwendungen. Updates erfolgen über das Repository und die Homepage. Wer auf einer Vivodepot-Version arbeitet, deren `SECURITY.md` älter als 12 Monate ist, sollte den aktuellen Stand prüfen.

Die `SECURITY.md` ist Bestandteil der Vivodepot-Distribution. Bei Stick-Auslieferung wird sie als gedruckte Beilage oder als Datei-Begleitung mit ausgeliefert.

### 7.1 Ausfuhrkontrolle (Dual-Use)

Der öffentliche Quelltext dieses Repositorys steht unter EUPL-1.2 und ist allgemein zugänglich im Sinne von Anhang I der
Verordnung (EU) 2021/821, Fassung der Delegierten Verordnung (EU) 2026/2288, in Kraft seit 20.11.2026. Nach der Allgemeinen
Software-Anmerkung, Buchstabe b, ist er nicht von Anhang I erfasst. Der Ausschluss für Kategorie 5 Teil 2 in derselben
Anmerkung betrifft nur die Buchstaben a und c.
Fundstellen: `http://data.europa.eu/eli/reg/2021/821/oj`, `http://data.europa.eu/eli/reg_del/2026/2288/oj`.

---

## 8 · Fingerabdruck je Fassung

Jede ausgelieferte Fassung eines Produkts hat genau einen SHA-256. Die Datei selbst kann ihren eigenen Fingerabdruck
nicht tragen (ihn einzutragen änderte die Datei und damit den Fingerabdruck); er steht deshalb hier.
Die Tabelle ist aus dem internen Fassungsregister erzeugt, nicht getippt; der pre-commit-Hook hält
beide gleich (`tools/fassungen-register.js --check`).

Die Produkte werden vorgebaut ausgeliefert, Privat-DE und Privat-EN ebenso wie Pro-DE und Pro-EN. Der Auslieferungslauf
baut jede Datei einmal und trägt ihren SHA-256 in das signierte Rezept ein (`"lieferart": "vorgebaut"`,
`produktPruefsumme`). Das Gateway gibt die Datei nur heraus, wenn die geholten Bytes genau diese Prüfsumme tragen.
Weg zum Nachsehen: die heruntergeladene Datei gegen die Tabelle unten.[^ohne-vorbau]

[^ohne-vorbau]: Das Gateway kennt außerdem einen Bau ohne Vorbau, je Abruf aus Rezept und Zutaten. Er schaltet den
    Service Worker ab und ergibt darum eine andere Prüfsumme. Keines der vier Produkte wird auf diesem Weg ausgeliefert.

<!-- fassungen-register:anfang — erzeugt von tools/fassungen-register.js --build, nicht von Hand ändern -->

Der Fingerabdruck ist der SHA-256 der Datei, wie sie ausgeliefert wurde. Prüfen: `shasum -a 256 <datei>`
(macOS/Linux) oder `certutil -hashfile <datei> SHA256` (Windows) und mit der Zeile vergleichen.
Fassung = die Zahl nach dem letzten Punkt der Versionsanzeige in der Fußzeile der Anwendung (z. B. v1.0.**818**).

Die Zeile „kern“ (ab v937, für v933 nachgetragen) ist kein Produkt, sondern die gemeinsame Programmdatei `vivodepot.html` der
Fassung, wie sie ausgeliefert wurde; aus ihr und den Modulen der Fassung ist jedes Produkt gebaut. In der `vivodepot.html` im
Wurzelverzeichnis des öffentlichen Repositorys weicht Zeile 5 ab, die erste Zeile des Kopfkommentars: Sie nennt dort Fassung,
Rolle und Prüfweg. Nachrechnen (macOS/Linux) am öffentlichen Tag der Fassung:
`sed '5s/.*/  Vivodepot — Bürger-App (Clean-Slate-Kern)/' vivodepot.html | shasum -a 256`.
Liegt am Tag der Ordner `bibliotheken/`, fehlen in dieser Datei außerdem die Teile, die erst der Bau einsetzt: Fremdbibliotheken,
weitere Quelldateien, Listen, Lizenzangaben und Bildmarke. Sie liegen unter demselben Git-Tag im Repository, ein Werkzeug setzt sie ein. Dann:
`sed '5s/.*/  Vivodepot — Bürger-App (Clean-Slate-Kern)/' vivodepot.html | node tools/lib/bibliotheken-einsetzen.js | shasum -a 256`.

| Fassung | Datum | Produkt | SHA-256 |
|---|---|---|---|
| v1121 | 2026-12-29 | kern | `e0136e41f08b7de40d0f028ee6ec3e90dca7857445adb2ada02f587a809b630e` |
| v1121 | 2026-12-29 | privat-de | `c1ef2dabaa999ba04db8240109ad63920c1165df94411ba40ef6320febdc2659` |
| v1121 | 2026-12-29 | privat-en | `0844c54f006b9d1a74d4a6eb1d5e583e5600346da36bf79e3744f447f7967577` |
| v1121 | 2026-12-29 | pro-de | `6cd7b543786c27f0c315f8e668f4f773e583bd87ad75220ef8873dffa74d2f4d` |
| v1121 | 2026-12-29 | pro-en | `178247059b0cc6f16cf24fcde392388257ffd6fa7cc4b045c8c833eea9bcfa04` |
| v1121 | 2026-12-29 | pro-de-kanzlei | `5620296d92aab79929bbbe9e5412b3a57e88832d219186ef7a8024f8d101dda4` |
| v1121 | 2026-12-29 | pro-en-kanzlei | `f184391a6bb420facfd73a2e6fb08cf99c35427343165e67b1569027036558f4` |
| v1121 | 2026-12-29 | pro-de-steuerberatung | `f390eb9fb5ff9325b5ee978fb9d7400ec54506bdb9d794fc870d4e9db1f05049` |
| v1121 | 2026-12-29 | pro-en-steuerberatung | `b45209d0bcb340d972cf4d6154c6858892cd06bbffeb7df534035d7360c07c1b` |
| v1121 | 2026-12-29 | service-worker | `890e51725e958308cbe87ef5253851412ddf823bdc2047831c4a2bd6a48b0ad4` |
| v1118 | 2026-12-27 | kern | `70154ee8e084306962f08b1e8a70263a664fc855b8b61bda9fc818cecfcf72b6` |
| v1118 | 2026-12-27 | privat-de | `f52c640836e6b61713a68d06cacc6a8522401fc1d0e7bb5c8d5a94384c862f22` |
| v1118 | 2026-12-27 | privat-en | `4bcbf4c6fefe1bbbb7340c5a584c15a7ae66b43b6b6672ba6f0c5629e97e3963` |
| v1118 | 2026-12-27 | pro-de | `a729af4aa2a32e9d8ce0b3037cf57e4c3bfee1ab9097248b3c9a366ed7274f2b` |
| v1118 | 2026-12-27 | pro-en | `b8a0cb8b38d48bd689fb93b4333ce0b30a24dd2bae8722df8add760f7545f838` |
| v1118 | 2026-12-27 | pro-de-kanzlei | `9e3e17fa31329db50968bb0c8fe5ba6c856bcd7ddc18e50304b54c25d37da01c` |
| v1118 | 2026-12-27 | pro-en-kanzlei | `1e355af96896b779800cf709f094b1516d22f13bd68bd9fb89f8bedd9950238c` |
| v1118 | 2026-12-27 | pro-de-steuerberatung | `f674d6d8bb5060c349468a0092190b4520c8122b29e6bbcbd645932542fe7237` |
| v1118 | 2026-12-27 | pro-en-steuerberatung | `2bc7974a8ed9ee0a87b128a70dd65f31e868df4755bea3de7ffa9815255a9130` |
| v1118 | 2026-12-27 | service-worker | `ddeb7981e2d352a2cbce38e04649e0a2876eea1d8264bd5fc3e11f87bbe2c9c6` |
| v1117 | 2026-12-26 | kern | `eafd6ed1468330d8a72ec68c0b484f7986eb21df872c097f46d77dff401a95ea` |
| v1117 | 2026-12-26 | privat-de | `19a1237e941e1162d0adf1778b94fb3a11e3ec508d13b44b0b9c196a36095927` |
| v1117 | 2026-12-26 | privat-en | `cf219a624a2d9381dda7eba16e384cfcc53e8217edeaa8077271e60a029cdad9` |
| v1117 | 2026-12-26 | pro-de | `2683af0892923021446719e3d58e6a726f086450e9dc58b7765d20134edd8da0` |
| v1117 | 2026-12-26 | pro-en | `39bc7bd17bf023d38d50c14ff210fea24e26236ae4f1207620da96fed01d6ee4` |
| v1117 | 2026-12-26 | pro-de-kanzlei | `0199b7f02adbde1a387deceb823e55779a5f397f8b2810f51f52632b598779be` |
| v1117 | 2026-12-26 | pro-en-kanzlei | `b343d21ee7f06960205c91cea4d8b0d1b594df83354f0e5240ff3ccc0d17c7cc` |
| v1117 | 2026-12-26 | pro-de-steuerberatung | `ec7bc047d00913d762e5d1813b6c3ee8d071a52b664adf6e0d190888c231e178` |
| v1117 | 2026-12-26 | pro-en-steuerberatung | `93cdc226454c6b0e3baca7c9b5ce028b5d85cef3610c7b7b21b65e36c15299b6` |
| v1117 | 2026-12-26 | service-worker | `9fc1eeebd4bc47ebd0a9a921ec1c15e5b5592d344914847586f78c57621489ef` |
| v1110 | 2026-12-23 | kern | `0ac854c91f3e53c18535b399b901595004d487b9c8bbcc2f89bd9c20b141bde2` |
| v1110 | 2026-12-23 | privat-de | `b11e79237777cdff6eeb2b4d1ef1321a0fde98a1af07cd6af35df2f43591a06f` |
| v1110 | 2026-12-23 | privat-en | `15f956fdf66e5ea8b9287e63d4ff8ad21801b28505e0fd91c21513e76e519a91` |
| v1110 | 2026-12-23 | pro-de | `476da7048d99ad3f6ecc54bf5b1b9c5c2144065590afeffbf60cd4478a2cc8cb` |
| v1110 | 2026-12-23 | pro-en | `c001cb65fbb1b1d29886d39e960da597a528c183c09d4c91213703fabe511665` |
| v1110 | 2026-12-23 | pro-de-kanzlei | `a086e00c3e4019be6155f6194711c433ece107d300e2a68227c534e2119389d4` |
| v1110 | 2026-12-23 | pro-en-kanzlei | `3316dba32a56db39b7bef27ed8078853d2a5348139e558f34a2210a7611b0818` |
| v1110 | 2026-12-23 | pro-de-steuerberatung | `c39167ce4be934ed68bffa2c2311a555af9fc3503689f1e32948c3f10346c481` |
| v1110 | 2026-12-23 | pro-en-steuerberatung | `8a7aea409029a50fe12bd0dbd55f3cbe369f4082d311ea44efc8d11d4d0b6198` |
| v1110 | 2026-12-23 | service-worker | `d48626d32501e7f0a5cbf81b8bde0e2180d7a3733ac8d1d0ad5fac014aaddf31` |
| v1101 | 2026-12-20 | kern | `2cea12c120561d4c76a51117856febf640a7a3d97b41bcf2bb57ec3f544707f7` |
| v1101 | 2026-12-20 | privat-de | `29cbc3a6752d361bd3e38675883c9d4536b57f504e1c4068d0d9bf74c26a254c` |
| v1101 | 2026-12-20 | privat-en | `0014e873bf32f019d7d13ff5bd237b2fc125525d012ce2bfb111250e6a1f4aca` |
| v1101 | 2026-12-20 | pro-de | `6b93c85da61f10e7a10e86636ce57f6db9515739296c435ca9c6e13014bf6f92` |
| v1101 | 2026-12-20 | pro-en | `84d225faa1ff2629d7132bc728c6cb52f6a1af4e6e0e6b30f989fb459ff411c0` |
| v1101 | 2026-12-20 | pro-de-kanzlei | `73118a72700460281eb57f04f4bf9f2881423718a099843579913f1bf9ddd416` |
| v1101 | 2026-12-20 | pro-en-kanzlei | `e083a447e2b8519e19b3bfdac90705a9f4cb3daca462285cc9f7e321a8b8bb20` |
| v1101 | 2026-12-20 | pro-de-steuerberatung | `80ce1b4487fd04f7b35d81f425c6b78f33475cdcca20ff3299e848df77e5caa2` |
| v1101 | 2026-12-20 | pro-en-steuerberatung | `e8a2c0815d198eb22e53cfce26ce82498b744b3c13ba4c18affa4cfe621e036f` |
| v1101 | 2026-12-20 | service-worker | `374efedf3a3ce6cd09f232bebb8155e232c7f3b352acb2d571fe69c459a41d1a` |
| v1095 | 2026-12-19 | kern | `2a905e6ee0613e1e2c6fd9f8e268ee8ed1b41afb30260e69faac3899cf573074` |
| v1095 | 2026-12-19 | privat-de | `d894ec015cf62fedfa9f57b5474e1116503a47fe8f51c2731fab98abf9fd1e54` |
| v1095 | 2026-12-19 | privat-en | `4e6c088f525abce0a25e37afc480e9760b89f1506467f5ed73108bb375983f4b` |
| v1095 | 2026-12-19 | pro-de | `acd51342ffab110f5cb1896b441f58128735ccd7c3dac9d1ff526e09c724cb3d` |
| v1095 | 2026-12-19 | pro-en | `b734cf32e16ca0cae0fea3ace379f8c35ae72d18fd4fe6b893edaaf4998bc1d7` |
| v1095 | 2026-12-19 | pro-de-kanzlei | `fc96b195b9ca9b7af8ea5ef857b6485feb3a409b8592107d2a6cecc031d1f522` |
| v1095 | 2026-12-19 | pro-en-kanzlei | `fefaaf240cc4ba8046c08bb27a6d9ed4f1bd9c490fbc02b9c9c14d3f86136c1d` |
| v1095 | 2026-12-19 | pro-de-steuerberatung | `8ca40528b440935aafa2b3b17cce58ff3661d55d1fe791e98c68997803e01ad7` |
| v1095 | 2026-12-19 | pro-en-steuerberatung | `5d4dece29a3b6aceb846c4fd6f2a8e2bce69e3ab7f679f40610f16316dc9e05b` |
| v1095 | 2026-12-19 | service-worker | `6be8bcbf0c719434a81802a10566873884a9521755736fcaa03124970fd9af4a` |
| v1094 | 2026-12-18 | kern | `1cae07586eefa0eeaed0d237de310e46d3fb2ecf08b07f4c420ee60dc730f8d2` |
| v1094 | 2026-12-18 | privat-de | `680f0fa590a79776fedf479bb6bc4a38b1e2b4fd3e1f4b462a424181019de4b8` |
| v1094 | 2026-12-18 | privat-en | `f8d8c3fda8fc6332388e29b26381063359fe56a2581e92e535041fd7cc07077e` |
| v1094 | 2026-12-18 | pro-de | `a27db9a41e33e7f9899d854dfc4c8a6f8f7bd0d1e31437519bb7d2a135e4d4bb` |
| v1094 | 2026-12-18 | pro-en | `f81d7a66d80ccc09f593c70a014aa44a931ceba0fa1ad8c69f0e5a816addb96a` |
| v1094 | 2026-12-18 | pro-de-kanzlei | `355bd61b65869e935d651ddc8495241ef7c7d9fe56a874e35a164a1c7a1c450f` |
| v1094 | 2026-12-18 | pro-en-kanzlei | `da3324d1b89bfd389f24cf8e5e1a090d8c793b6e645aa90f83870a72943bf4d5` |
| v1094 | 2026-12-18 | pro-de-steuerberatung | `f5e467a6e502fa39647eab6bcc630c5c4190050462e2e50f47ff67aedb4f6ed6` |
| v1094 | 2026-12-18 | pro-en-steuerberatung | `5dc6f99cb4c93d6451640b6eb366846de217bf19a0e290d4c1c09d08ddfec9d2` |
| v1094 | 2026-12-18 | service-worker | `1b53c6c7ad12aad37a00b99353ad90b7b38b64c0ffbc6960bfe9740d7efd5049` |
| v1093 | 2026-12-18 | kern | `14f277e38025b01c24a400fcaab0ccc3edcd8df2894d8e49191c2a5880269cd3` |
| v1093 | 2026-12-18 | privat-de | `92505ed3721a5fd76887a888c666f68bbfd9b656d1a5394f3596382d0f3f3175` |
| v1093 | 2026-12-18 | privat-en | `5230a2e3a8c2f141a0c24008de3f083c59912fbc5d98001f579a41bfbf1510d4` |
| v1093 | 2026-12-18 | pro-de | `fdef4a732123d17c021a29b475e615556ea22755ed6ba65c7f6bc29d4e9b20e1` |
| v1093 | 2026-12-18 | pro-en | `909e9aa2462cca911a7dd7d2058fe38de663e5305ac058a09d51143987e13931` |
| v1093 | 2026-12-18 | pro-de-kanzlei | `6d6aa8f26824ae68f96f9d893f34e3e288394429eb7a03c1d39baa1e886f016f` |
| v1093 | 2026-12-18 | pro-en-kanzlei | `5d69e565a603dbbb72a22bb07720e59d7654ac674176aaab4dd83135363620c6` |
| v1093 | 2026-12-18 | pro-de-steuerberatung | `6d84759430fffbeb1872ae778fe98ad09b1e95e8b8a775b2a66a7c72d60af875` |
| v1093 | 2026-12-18 | pro-en-steuerberatung | `c8911e1c86290be20a210ccf022d712e49cc8193ba10c31b40b6aa1c7f484a5f` |
| v1093 | 2026-12-18 | service-worker | `ec1c20b209a71931ec0b56094aba701ae12983c393db32e20b5eac5f1b164133` |
| v1092 | 2026-12-17 | kern | `d2b5a7a6d385ffd2a46a0ad702671c2f9b601aa50b290a42962b7e935cfd9a1b` |
| v1092 | 2026-12-17 | privat-de | `c33cc13d124fb70ce278e8abb1a6152cdf4bed21391f61e3f927036be2bcac93` |
| v1092 | 2026-12-17 | privat-en | `8ff47047f379fe1d3eb30eed696207aad0c97f86a56236fa9a7c879907301f90` |
| v1092 | 2026-12-17 | pro-de | `e9ee7de2f07a5580a5337d21a86b0f639f5dbd1b79be1a3ee379925c5e4ecd34` |
| v1092 | 2026-12-17 | pro-en | `3bbb44e5e65a2ed4a163769a1616056c75d26270af8d931365d8f6521a91078c` |
| v1092 | 2026-12-17 | pro-de-kanzlei | `6808e739b276432abf0670e5697b070f76d2e80ff7aa554f33186e5aec00e5df` |
| v1092 | 2026-12-17 | pro-en-kanzlei | `8e9fac07abdd5b7a60e266dbd00ea8a8c2a9b6ea8b8dc4100fa8828e3c003fd5` |
| v1092 | 2026-12-17 | pro-de-steuerberatung | `beff6e09a7e6d97dd20827beea430e5d3185ce1d725bd558412c0e910e72d884` |
| v1092 | 2026-12-17 | pro-en-steuerberatung | `d487b565e883872b8c56fcfa87f60f8ad9857a607de1e258bfb17e06e8c4438c` |
| v1092 | 2026-12-17 | service-worker | `6384317fd9291cf8594d9ea38e385392f0b1be7bc555736e54af5ea8efbedc85` |
| v1091 | 2026-12-17 | kern | `8d4d032907f7595e775751eb7e4e271653e73e57e2636b92c9a525de58b60125` |
| v1091 | 2026-12-17 | privat-de | `b822102e1a7d9036b2bea20be04538abee291c5ec7470efd642b87825dae55b6` |
| v1091 | 2026-12-17 | privat-en | `75c4869cca48e1e4342256608a9558ea6973b744dcd4bda1535e107461028998` |
| v1091 | 2026-12-17 | pro-de | `5a18bf96bddfd8f6a2ada834c6b3f29808cb8c0305652588475f5a8952ce7c1a` |
| v1091 | 2026-12-17 | pro-en | `cd5c6701aee04470cd027eb2e0df04f9c99f8229c00da06bd05217d8a456f6a0` |
| v1091 | 2026-12-17 | pro-de-kanzlei | `0f8e67664cecbb19d839db2c869185bc5963f83d992ce54464484afca43202b1` |
| v1091 | 2026-12-17 | pro-en-kanzlei | `81a6a09c369d441c6d658f7b08800f308df6524cde944a2b80e0c50522afbc59` |
| v1091 | 2026-12-17 | pro-de-steuerberatung | `a6b3d569d82030499616f3d3ce57fee65f994ec55a2f4f36205fa51a259e0e2f` |
| v1091 | 2026-12-17 | pro-en-steuerberatung | `cc191d60e614bdd3ccffc0f52f31385a17de3ed5be76b09372e6425b7bffc93c` |
| v1091 | 2026-12-17 | service-worker | `a40f7752feff101ebd85ac1687c4a999a8f3ac288594a042180888ca58856bc5` |
| v1086 | 2026-12-15 | kern | `7359ab4cd8fd64cbc91a546c612ee31866c1fff81a2b4775172571269425b152` |
| v1086 | 2026-12-15 | privat-de | `66b1877568ade17ed607a0faa300804bbe3950191670fdfe89aa25dfc2b6c2a9` |
| v1086 | 2026-12-15 | privat-en | `4ac98adaf619569acaf129fa4f0e5557ee69584a57055fee6ff374d784eeb118` |
| v1086 | 2026-12-15 | pro-de | `30a28a4dea5b305a45fb5f77423bec48163398b80df030ad7a02c79b1cc04239` |
| v1086 | 2026-12-15 | pro-en | `f77e398b2836f3f968bf2a9d63adc45095cdde47ad045f26aee107d25e9728c9` |
| v1086 | 2026-12-15 | pro-de-kanzlei | `4a8a0a43d13da2dd54955be945dcba48cb04a0ada555bd0510ad68b9fcb7e242` |
| v1086 | 2026-12-15 | pro-en-kanzlei | `125d2f21e5d184039a03b19f6df07200b16d0aa7ebdfb6203f6fdbb308d985bf` |
| v1086 | 2026-12-15 | pro-de-steuerberatung | `787c252a924409206d99348e595e04f7e8c39b985b391898931992c974ede92b` |
| v1086 | 2026-12-15 | pro-en-steuerberatung | `9d34d38c1d27a1a8e2942a59eca27f922c92644a68d7f03a2a73fc22758be6e9` |
| v1086 | 2026-12-15 | service-worker | `d42992d2b49cbd7bff04f983142e1706cda19bc5027c0dba9cda27c4b9e5ec24` |
| v1085 | 2026-12-13 | kern | `e690a51e4a07f28165e19dfeda0f61d54b5b8f1b02da64409a22a37dd2a41d83` |
| v1085 | 2026-12-13 | privat-de | `12e9a00dc1af227f42162f7e352a3e944edc1593373737a7cfc6423f40999a65` |
| v1085 | 2026-12-13 | privat-en | `c4d6e5a7dabc5e72917c5c3a3863258409ebbb77558f7435da1f2394f2972a10` |
| v1085 | 2026-12-13 | pro-de | `81c090f398c91fbaf13c7b75f8e8a6f9273d7e1db97bd3ec4d55bc002d59e310` |
| v1085 | 2026-12-13 | pro-en | `26398784201fec69044f3fcabefc0fec7417b470c53b4674e42e28b0c4aaaed4` |
| v1085 | 2026-12-13 | pro-de-kanzlei | `c21d85695adcf85bb45393b1011bc1d582ee43892493e037840bd8779ddf21cf` |
| v1085 | 2026-12-13 | pro-en-kanzlei | `a72ad0298cf4149f8e0115da0a6d382aee45c4c86c10bb750e6404bf5839903c` |
| v1085 | 2026-12-13 | pro-de-steuerberatung | `77a8efeb3d189dbdd27bd7cc623993211a0b80ce60f5800c556522a32643c33f` |
| v1085 | 2026-12-13 | pro-en-steuerberatung | `36137788a71aa34575a2a97f5b04e95fe26c2a87d17e2813f5ef697cab34b2d1` |
| v1085 | 2026-12-13 | service-worker | `3db0c081ede5fa607f60671dade698025c0441441c25702852fc4f02fd6ca6f7` |
| v1084 | 2026-12-12 | kern | `7df0160158755bba6d20f10fbb0665a6b1492ee4394b5f07dc931f3f6307fbb8` |
| v1084 | 2026-12-12 | privat-de | `bb127d2d3c04b8e05dd3d361883bbd7556b1d9139e9947be32708a27f1028057` |
| v1084 | 2026-12-12 | privat-en | `e1d7a3de9382f09916b828755a2afbbddb418772a3918553d0a9ebac1c86ccc3` |
| v1084 | 2026-12-12 | pro-de | `3cc64ae9de770132ceec8721168f5749289066a48dbcf55280300373858678bb` |
| v1084 | 2026-12-12 | pro-en | `4f43db634c1d2cf4680b498cf1c712f85ba5fd7b19200e8aeb06497c3365aa3f` |
| v1084 | 2026-12-12 | pro-de-kanzlei | `d656907416a9597a22b5b35207d0083be2d7c1695334d990c2f51d8a2100e6c1` |
| v1084 | 2026-12-12 | pro-en-kanzlei | `135fcb88e0a1985e76b6adbc49cc6b243e3fbaabec410a7aa3c27d4ad4010e60` |
| v1084 | 2026-12-12 | pro-de-steuerberatung | `dfa14a15add70aa0836af26db5d5ada184d78dd037e73341ecb615482d6e2f55` |
| v1084 | 2026-12-12 | pro-en-steuerberatung | `6db41f569253b49ad9779d8f177907932e4ea9ae632f890355b5dd241275a625` |
| v1084 | 2026-12-12 | service-worker | `128ab62b25f6e9ed6419e0441655295eb7a2b4bc43241e9cbc26c4b9bb9b8760` |
| v1083 | 2026-12-12 | kern | `c9449d13ac87b03c84387f65d94a12c4ff909352089961b50f83aa7633c4185e` |
| v1083 | 2026-12-12 | privat-de | `4fbe90641fdb3b66f078cdee9900e9e5a7eef25c1311dab1dc995fcbb7b49255` |
| v1083 | 2026-12-12 | privat-en | `b43108269f291896be21c879066b2ff41f192a63a3987402ef1a75effa183fe2` |
| v1083 | 2026-12-12 | pro-de | `3ea06609d39e6692b83f5e003ed76bfd4ecbbb3d0c2bd11659b7b0c91df34884` |
| v1083 | 2026-12-12 | pro-en | `99d68c7cce48cdfb2f0c3008de23545941c0a4ec47ca7e4031dba5df02f380c7` |
| v1083 | 2026-12-12 | pro-de-kanzlei | `6112a26d29e463afd62aae12fe1472a4bfea0b1983d169665b1956e2d951a4c9` |
| v1083 | 2026-12-12 | pro-en-kanzlei | `7ab1850c929d4f6e8f97b00ffc375f9ca8006403dc645d5fd6e9e9ed90953952` |
| v1083 | 2026-12-12 | pro-de-steuerberatung | `8aadd9ef790298a9ef3409f21ded6744d222607f7a5cd19bab9643b894576e96` |
| v1083 | 2026-12-12 | pro-en-steuerberatung | `4441ac08b0536dbc4a6ef531c4de0cea3460fda05a95376a62fe56d2418414b1` |
| v1083 | 2026-12-12 | service-worker | `fff9ce30b2ee5b3e6a983ebd3e479cf1f9489d2b8e57dd5b7f98b9dac0af2bab` |
| v1080 | 2026-12-08 | kern | `474bcc0773e105fa44d9cfbf459a882d495d93f2c8d125cf56a389213e5cc489` |
| v1080 | 2026-12-08 | privat-de | `4ef713311d848df90d0913cf4654edbd0e14e3c0876c9cad25ad1964b93a8b0c` |
| v1080 | 2026-12-08 | privat-en | `140d99f91b70d415b897d2c617569ea6e8a7f06d6eab95c2bfe3dedfc06c683d` |
| v1080 | 2026-12-08 | pro-de | `9d8874a1d0d8d39c09424f0d326dd350a401715e3c58492c11a9575216a72044` |
| v1080 | 2026-12-08 | pro-en | `a73798fa8e83c95e1452e70b124e21717da45aa99dc97bf225df16344ee48245` |
| v1080 | 2026-12-08 | pro-de-kanzlei | `c8f29907b76bdb3a0ea38dcc5fbfd2680767507ab7ba46c75b84341cbc84b64c` |
| v1080 | 2026-12-08 | pro-en-kanzlei | `75f01f24ab93c48424c09858ace4da04ee9d5f09faab137f148bac0d9e4943d7` |
| v1080 | 2026-12-08 | pro-de-steuerberatung | `88a4972a9440ee70b54c74a9ecb6a845f84c0e8b0b93351d6849f3882778b55f` |
| v1080 | 2026-12-08 | pro-en-steuerberatung | `e088e3c14431fec44c0ce50ec235fd551aece114d2d89f38446099e6d337ad2c` |
| v1080 | 2026-12-08 | service-worker | `1f50aa46242ff7ce45d779adc2a6232e13b9deda1df6c048ce00e00ea5b16420` |
| v1079 | 2026-12-07 | kern | `d22e928d4beb8ef69fe60f41f271047f88b939052c445c764e43a761818ace98` |
| v1079 | 2026-12-07 | privat-de | `335f7a464b727c6b39abd3417e7da83e3ffc7034997966194c93299f28fbdf71` |
| v1079 | 2026-12-07 | privat-en | `a653a392c2c647330f3bddf56ca5dd13f2bced58e68c79a414a9ccde6a9cd98b` |
| v1079 | 2026-12-07 | pro-de | `90387feacc5f1e07db6c0c8be49960a14d26314b19026e9b4b4c85e6bfaca7f9` |
| v1079 | 2026-12-07 | pro-en | `3c51378f7b07be9ab0e5327877387ca41035fece285e764063e6dd8277fdfd8b` |
| v1079 | 2026-12-07 | pro-de-kanzlei | `653e1df7b7ea901bede151a5877588c22e72bc001e1ccbbc5d3f92805448866b` |
| v1079 | 2026-12-07 | pro-en-kanzlei | `da139d92e857006e765e6e699d891fe5b284dbb64f1198d8b7684c44c0377059` |
| v1079 | 2026-12-07 | pro-de-steuerberatung | `3005cab0dfb346f68f459810cb77852b3d150d4464f740c0da0d5a5f69fdd4b1` |
| v1079 | 2026-12-07 | pro-en-steuerberatung | `af9fb16dea620a7d90bba6ac483b3d37867834bc1f35a5bc027d0a829ffd960f` |
| v1079 | 2026-12-07 | service-worker | `97756ed2a098c2a7c7db1f331a5f67f05d315d64751530432878e9430c597193` |
| v1078 | 2026-12-06 | kern | `d1b097550f5c0c5ca838ffd6a903a47652982ab00ccced4138d8f31f793da345` |
| v1078 | 2026-12-06 | privat-de | `827a5c966bd22994c718dbefe3c26152668148dffc483202f3497f5361a6287a` |
| v1078 | 2026-12-06 | privat-en | `dce9c7d708f7808665da68b0cd8ce1ac5dcd110bddef05a23c54dbf89d24acfc` |
| v1078 | 2026-12-06 | pro-de | `931279de336cf0068aea3b1d887fc5b1ca4f1eec9fd70ab718eb4350bd176d63` |
| v1078 | 2026-12-06 | pro-en | `eaf3a64d95e23dec9a083fdccc2f4dfd8a9da598d12f72c3740c738a12a414f7` |
| v1078 | 2026-12-06 | pro-de-kanzlei | `8c82b926b4b3342bb512e45a9560ed3cef4f7b5e79ecfcaeb96acd1e6d514a7e` |
| v1078 | 2026-12-06 | pro-en-kanzlei | `81a89320cb0fefded73bdab60b5d83124c77d148a0c34b43f5ab2205496ab5ff` |
| v1078 | 2026-12-06 | pro-de-steuerberatung | `bf199a5ddc1814bda1e18626f5a98edbd3cf879e9f219842a91b7e91a0424069` |
| v1078 | 2026-12-06 | pro-en-steuerberatung | `2cc92495ee947985d7ad868e82693a3a59a7b67ce586276cf207d61eff69c0aa` |
| v1078 | 2026-12-06 | service-worker | `52563a1544c027e7b898673cd926f48cacc3d37664007c5360805338ff9f355f` |
| v1077 | 2026-12-03 | kern | `8ea25fea683e5bad910a442029b59cb1bb475d30e50d096d520cefc75ab48698` |
| v1077 | 2026-12-03 | privat-de | `7f7b3c9f479af93987ef57e7b813e404ba152fae038d622a0aa3e7b4ff718652` |
| v1077 | 2026-12-03 | privat-en | `a7635dc6c72d59acbda122529e93842cb4f744542fcf0d436fff91268aec12a2` |
| v1077 | 2026-12-03 | pro-de | `675ef8eca775e58ab394e91ddebe93e19a0f03b2a96808537c85c96a78dc97f6` |
| v1077 | 2026-12-03 | pro-en | `3312fbc7d68da43d6d59dc66618d1807ae39bb516a9317a3df39f675b931d45e` |
| v1077 | 2026-12-03 | pro-de-kanzlei | `7aa04554a6be27c8011c102a3e8a0e0420a857a215b3b7a3be3a5ba6e408cc89` |
| v1077 | 2026-12-03 | pro-en-kanzlei | `58a1b0963fc03458afba6c69a38fc909d75b0308c1eee89b8fd0f7aeb41a5de2` |
| v1077 | 2026-12-03 | pro-de-steuerberatung | `3593bc4f4e7bd662cf6723507227a949a233c1865be32d16b75f8988f0cd5f10` |
| v1077 | 2026-12-03 | pro-en-steuerberatung | `1eac8d4e824c30a72bdd174a7dda1cf45e22f3d88476ce5ec0c1c3d6e2df5a9d` |
| v1077 | 2026-12-03 | service-worker | `53eb87a79d60e49d94bc24e9e55e1ff4f4b733e6c6b71e5654cf6291af7b8e2c` |
| v1074 | 2026-11-27 | kern | `b7bc0087ea809d2fe63223b095024eb8ff7fed63b69cc70859bbfbddd390be47` |
| v1074 | 2026-11-27 | privat-de | `f91b594f40cbe5563230c78456d649f5205675eedc587754c5497840acd4b9cc` |
| v1074 | 2026-11-27 | privat-en | `d79ea73a6f83a60a0a26de2c1e0a31b822765a18b054cd0c9139a0fe1cdd35ab` |
| v1074 | 2026-11-27 | pro-de | `de3dce57025aeb4cbbc1e88a7099e9077d85ee42abadb10f9746b0eb9fc2aadf` |
| v1074 | 2026-11-27 | pro-en | `981671c3e6a4a27ea3d3dc5bfddc9daa1d44c840aafba1cbd848de5f85c0b350` |
| v1074 | 2026-11-27 | pro-de-kanzlei | `f4b5712a337c3cae302cc437caa7427c29009d72c3679583cb8bb8e5eb46de31` |
| v1074 | 2026-11-27 | pro-en-kanzlei | `039645db33f2511e1ee32cb4b4e5d3a3a929e99e781493307323d09e4c37ad80` |
| v1074 | 2026-11-27 | pro-de-steuerberatung | `2d675f246acf546cea45052ae3d757a56ce870943acc21af525afbab127002a7` |
| v1074 | 2026-11-27 | pro-en-steuerberatung | `2d017f0c23c91ae2a8590faade24f7d367249b156a571ede35ea73c5192c872f` |
| v1074 | 2026-11-27 | service-worker | `eb67eecbe0687360b5239958d22d61d9f33262de8331c3c9a54341f6f6307750` |
| v1073 | 2026-11-26 | kern | `1ff917cf77811ca6dc46950ec6a61a1dd7c62b0b2cde7f726051087893978fef` |
| v1073 | 2026-11-26 | privat-de | `a9eba111b257c8ba56a2b85317bdcdf1a055424969d393f6d1bf7952843fa484` |
| v1073 | 2026-11-26 | privat-en | `e0260b5506c53dc23ae9ec523ea506b5a36ff017c249699d2e4a52230ecd259c` |
| v1073 | 2026-11-26 | pro-de | `ef95a898e5e4cfbf32722f4aa92e359447ebf28908b90eb110d75f9427851d2f` |
| v1073 | 2026-11-26 | pro-en | `85d5b24abdb361ff7ad0b8a360279a13cbf6cf8edc186d3981aeca25ff49cd19` |
| v1073 | 2026-11-26 | pro-de-kanzlei | `48f7081ee733076f6f133c4ad943efbffd210d0f0b2552c28db364a1c56e5ece` |
| v1073 | 2026-11-26 | pro-en-kanzlei | `335c01cb05149120ffac2b7adf2a70303cdb9091e2c4efe32d3919a6341a5380` |
| v1073 | 2026-11-26 | pro-de-steuerberatung | `16f496f3f90bc492d1c2a8381743e29b9c00648b405ad8117840181da0b136a6` |
| v1073 | 2026-11-26 | pro-en-steuerberatung | `84bc407836d6d3f0ac620f43d70e7e4a231b7918af993b44265b5adbc2e03a47` |
| v1073 | 2026-11-26 | service-worker | `07310e53aaf32226cd8e157988de32e367a97236a41028383bea0f21295bec9a` |
| v1070 | 2026-11-21 | kern | `d1c284b49b3cacbaafa834a887b9567660b891edf126651003b6305f2cb6e967` |
| v1070 | 2026-11-21 | privat-de | `847bdcdd8b0c9c05a1a5d2e2af0cbe1b3e5fd2570c5c73b1070ea754bad530b6` |
| v1070 | 2026-11-21 | privat-en | `b2163ec9d10c09a5fde2afd94d795a4e72373a176d21972d26c1e55bcbb0a422` |
| v1070 | 2026-11-21 | pro-de | `e4ffdb385fd9df7828da835ce1b406ee571da1260882b10db18b6057f251daea` |
| v1070 | 2026-11-21 | pro-en | `a45435751b4871979cf92f5cf19fef27c4333ae3055dacb429718caf4ec62e0d` |
| v1070 | 2026-11-21 | pro-de-kanzlei | `37183a583fd21ed1a8c360f5051c62cefa6604f3b1515b31c6b098628981cff9` |
| v1070 | 2026-11-21 | pro-en-kanzlei | `bf1b386e4077aeb3d8087b2dc371426df74e6e50aad9bdff08590d11c292c7c7` |
| v1070 | 2026-11-21 | pro-de-steuerberatung | `a179bd4d3e81b33f9599ca26a2deb0216fc82ad770871e4c4ed74940a859ff40` |
| v1070 | 2026-11-21 | pro-en-steuerberatung | `788094918c753e8202ea600d59bab78b24892ff84abc4ed9ee4e91347bbdf02c` |
| v1070 | 2026-11-21 | service-worker | `2ec2082011539c19cf62c8d3193f1967b068870c924400b75f1bd2ac0e7816e4` |
| v1069 | 2026-11-20 | kern | `0c1032b23e118fc8a8b29c68f4951051f14646ee69c731c1ab09120a6d2b0f4f` |
| v1069 | 2026-11-20 | privat-de | `2a6aa6dc12fd71f93bce93c6aa90426d901e13f3cceda37418e61c00e8a4cb13` |
| v1069 | 2026-11-20 | privat-en | `5157513bec7fc97d734baede9652699d7b264849a0194ffa3c89613111b1dab2` |
| v1069 | 2026-11-20 | pro-de | `af750efbd3574f81e8b8230674b8fc72ad67e80d094e68806b4f59ca0084621a` |
| v1069 | 2026-11-20 | pro-en | `aad8e260d73fa8c66701bf60cb3502be8977ea0cad117dd7933577013af114a0` |
| v1069 | 2026-11-20 | pro-de-kanzlei | `d1667ecddcd6a521c3ab86ec8ab8b6522beadc5a4b6443ceba5d86800e1bbc39` |
| v1069 | 2026-11-20 | pro-en-kanzlei | `8f0e377a0cae72ad5fecdb74d4fc0ba160d5c26b9cab25a4d7b973105b6ef00d` |
| v1069 | 2026-11-20 | pro-de-steuerberatung | `34c8956b89820d4feb0f99ba6481691f605b3c5cf0cbd1a278325cc52e473e10` |
| v1069 | 2026-11-20 | pro-en-steuerberatung | `3ff50b4da4790c05becffb9513c28436b5416ffa347b53b6d5bce62ddcca0f63` |
| v1069 | 2026-11-20 | service-worker | `973a393d5934ea09f89e785aec0e631525672c1fa58f03b3d66ad8bd347fd58f` |
| v1065 | 2026-11-18 | kern | `df656608a1c566ecc08420d4b9e2531f6ee272589e61f72c27f2b002b65718f7` |
| v1065 | 2026-11-18 | privat-de | `e7d3ea15470f81a1ebefe4d21ab37861c81c54498ad88c5f59ecf5e1d1c3d436` |
| v1065 | 2026-11-18 | privat-en | `80b457c8a82434f84f2df4c2822509733db1459435d6df0f375e408881ee7d52` |
| v1065 | 2026-11-18 | pro-de | `d9de1363dc7c90baa4233418166c99f807b003d7a6687a5511ecc7606395cceb` |
| v1065 | 2026-11-18 | pro-en | `4440f70cfe27afb17f15093943d62c2580f3aaf08324850ad0fad3487b8e8b1d` |
| v1065 | 2026-11-18 | pro-de-kanzlei | `86a4f238e75af26308eee55e66b0a1bd5feec7cab89482cae0be714e14e6b489` |
| v1065 | 2026-11-18 | pro-en-kanzlei | `aa4965614473f2754393f82a30272ddb8c634924cf7ad05f7eb6ad044389a2c9` |
| v1065 | 2026-11-18 | pro-de-steuerberatung | `13163080e055e81a448299f33b4b8f0e9135268ef5d2a61489f5132ff762fe8f` |
| v1065 | 2026-11-18 | pro-en-steuerberatung | `92f4a3afb9dd31b5b7724b9b4ea79a4dedb7024fac1acbcb63c7d5792d8b41e7` |
| v1065 | 2026-11-18 | service-worker | `bcacd8cd6ffbef09df3fd361b95471d07556489cd7d5c6531e776b32c5c31521` |
| v1061 | 2026-11-15 | kern | `1628e379c3e8ea5f5316209e164e81371de08c5e13ea03f5d11cfa9337a6cec1` |
| v1061 | 2026-11-15 | privat-de | `db5caf395bf08125c1c4046987edfd5a547a81a35f551baaf7a591789e919b13` |
| v1061 | 2026-11-15 | privat-en | `063126428080e2f66c9f69b9530eb2e4df80f4a15db3659df3bfa4a7b854477f` |
| v1061 | 2026-11-15 | pro-de | `090bed432377eb68f472946d750b532c1b2849da3f00c691bfdd0adf2f04dee5` |
| v1061 | 2026-11-15 | pro-en | `e1a5788baecd5586ccf09eeb67f2b442b3aab4b64332ffaa416544ccfa3405a1` |
| v1061 | 2026-11-15 | pro-de-kanzlei | `704b6d4e9c0ab6e7808716e8f48ea63a23ba93a848feb3723cab0253ba12fd95` |
| v1061 | 2026-11-15 | pro-en-kanzlei | `58ddfc3b4ef4e290873c6d952b6982d238d90ed03ff1276c67d3108791c3a989` |
| v1061 | 2026-11-15 | pro-de-steuerberatung | `5835226ea875bb6a3f941f5fa789fb136d0a3f3e1c977d01a4b537752fa86504` |
| v1061 | 2026-11-15 | pro-en-steuerberatung | `0e1650aae00cc644c2527a2937e67d5abc70e3c8946238339a39b78f32c44b55` |
| v1061 | 2026-11-15 | service-worker | `ed949aec432d90b7579879c0f571f16a7c99cb71a466a1c1af638d8780c1610c` |
| v1060 | 2026-11-14 | kern | `cb9e888b7e26bdf051999142ea87ca69576fef6296dfa94a4fca6327023fc843` |
| v1060 | 2026-11-14 | privat-de | `8694003bef48bfda9da040bdff1dbec9a6ef970838dc3aa3504bf080feb4d683` |
| v1060 | 2026-11-14 | privat-en | `086c66d0bbda79c29711df0a04593c4ab17fd05d6871fde4778b64f8d99a2bba` |
| v1060 | 2026-11-14 | pro-de | `60178fd07e1824a27cf3d9f9e329089df3eec3aaf8ee723ecf3747500f4dc9dd` |
| v1060 | 2026-11-14 | pro-en | `ebf185886f2a99d39969181dfcfabe1137acd1913aadda1357bf0ebfacc66b9e` |
| v1060 | 2026-11-14 | pro-de-kanzlei | `6563134a553b406f8ae6e4c707f79c12c1b807e79db39e9b27131239f9363973` |
| v1060 | 2026-11-14 | pro-en-kanzlei | `d423a79e92d2c980a1b5c7b807dc5a6acb22ae0ce3d1fcb4d95adff1e39fa2e0` |
| v1060 | 2026-11-14 | pro-de-steuerberatung | `4d8f02b1067b7d6b0ca5ac757ca1b1331907474e7430ece282bbff1565501e8b` |
| v1060 | 2026-11-14 | pro-en-steuerberatung | `428b1155b11fdeef1d25af1fcb3024ffc52e26c58ccfdd704a85a6f4f4aca906` |
| v1060 | 2026-11-14 | service-worker | `5f60c0d7611e71f2eecc4dc1159ed51a544ed23ac71d5ae69fab9ba1331b27e0` |
| v1053 | 2026-11-11 | kern | `d3760e9e750f1d83e9d47330cc387e404bfcfc5ba90d78023423ad41808a5711` |
| v1053 | 2026-11-11 | privat-de | `4a0c81b0c73b3b0b5ada2a1d298208dd6a70d5fc864c697f69a160d5e022dd8b` |
| v1053 | 2026-11-11 | privat-en | `33d24a67699edac1cfb6432a557c8d4de153b3b998347e7fe644e61d89251fc1` |
| v1053 | 2026-11-11 | pro-de | `6ae1993e515f885ea109170242c4b89f361fb456bbbd6e0695721b2938ef29af` |
| v1053 | 2026-11-11 | pro-en | `b260ec3ee22bfa930f9036de1f3d59a2d44b9cbdc9727df97be4c0b302035cb1` |
| v1053 | 2026-11-11 | pro-de-kanzlei | `c54ce0d9cc2ea91d119e08133993d1654a4cf73937f96d46513580a188979ea1` |
| v1053 | 2026-11-11 | pro-en-kanzlei | `2cc68da2bbcfb1db43f77a030410f74d522e387d3adb455086e9e8c31ca49f78` |
| v1053 | 2026-11-11 | pro-de-steuerberatung | `d498a547bce9c47025b3f4c79d8ec4516eb8b89c5c2fb1f6d5e4e1da9b0f0cf5` |
| v1053 | 2026-11-11 | pro-en-steuerberatung | `43ee84dfecd2f763f20a4751f30dc79656c2683f8b1826fd9940fba996c08414` |
| v1053 | 2026-11-11 | service-worker | `429a09d377c9b349bd34af2a45d9f2c6b5031530925366d137db26b42676c4c2` |
| v1052 | 2026-11-10 | kern | `88dbbb0c53de5320845642521367584d36a27f9bc839fcb2698c4cc98d31bf8f` |
| v1052 | 2026-11-10 | privat-de | `c1e78ebd6988be1140da73bc454ff1d92f1368fc76918f03148d82708fe1f86e` |
| v1052 | 2026-11-10 | privat-en | `d18c118d21aa756f641e6e047c487ef7a596ebb765ffab13b811d9407e9f7337` |
| v1052 | 2026-11-10 | pro-de | `99d480da5c13e86e32ace88803d5de6e0a2e93fecebd8c8fe72e3221f71c75b0` |
| v1052 | 2026-11-10 | pro-en | `1b9473f105a4f481df5a55a9ace60a083dc0639b73b453bed02900702a309a48` |
| v1052 | 2026-11-10 | pro-de-kanzlei | `1d9c331916283011171d628b728abbb086dda0de77e675f3c4fc7f41e76cd191` |
| v1052 | 2026-11-10 | pro-en-kanzlei | `34891d7600f70c9ba7fa18df5b2858bd447bb9c5bb2971966653868d232afa28` |
| v1052 | 2026-11-10 | pro-de-steuerberatung | `586d41346d1cdc0d886c965b828819bcea5211e7579b50926cd82acd77c85468` |
| v1052 | 2026-11-10 | pro-en-steuerberatung | `f103dc775007560901509e41a4f5e998160b02d657c3d37c1157db0eacd8610d` |
| v1052 | 2026-11-10 | service-worker | `5b79767a324724cdf41e3421fdbbcf4958a0c95ebd71d8dc0ec456dcdd955ebc` |
| v1047 | 2026-11-08 | kern | `a8b24eaef41965fb37e9e410d20d1cf1a914d333feed7be2d3d9b36e0955c860` |
| v1047 | 2026-11-08 | privat-de | `9267767b43be2631c833fc6fba7a3a4fed93d8c237e102d037767203d31f26fa` |
| v1047 | 2026-11-08 | privat-en | `f32884758b9b82897ccb98b5a203e15138d691c6756fcf7dcbb4b9f813ab0525` |
| v1047 | 2026-11-08 | pro-de | `685f0b0485229baa0cb83499d0bc5a2ca541ff61b4609b6cc86ae4ab115099b6` |
| v1047 | 2026-11-08 | pro-en | `a861a83228ab2af5fb4a3157ca750ae54efdcfec929ef0e08bd63ae500ca19e5` |
| v1047 | 2026-11-08 | pro-de-kanzlei | `2bd16dc97ec9f075e35f81b2537fd87fbf0322198352d9fc4503a42402c77fb6` |
| v1047 | 2026-11-08 | pro-en-kanzlei | `b1cb1b5dda031c274d1bdae12ff8c8988514481130c28a9f9c49b46b0278f994` |
| v1047 | 2026-11-08 | pro-de-steuerberatung | `32b3d1861e40f811f3602e224f35f62ceb13838db13b76303222abe9d360ba63` |
| v1047 | 2026-11-08 | pro-en-steuerberatung | `f0f34ef9f984c686b3d2a103a14df17aa333daa89b294ef4f5f8ae32b37026d9` |
| v1047 | 2026-11-08 | service-worker | `6cb344d550860ebf174b1ca797c97e001b798e3cbd110418241f2b0d1b570ceb` |
| v1040 | 2026-11-05 | kern | `1fad2db0eb15c74d89be5bbd0ab442b74994aeb925c607ecfd761e94d2fd467d` |
| v1040 | 2026-11-05 | privat-de | `d899b336374ca9ba0884b5b0be233ee8622079d724c9476e27861ddc02bfd6a0` |
| v1040 | 2026-11-05 | privat-en | `1810b0bc3def5049e91a784188ae3db5f080b545fc4119c99d94e7bc57f209f8` |
| v1040 | 2026-11-05 | pro-de | `24098f41c4bb4f4bcb782166289da1bc8bae37e7b7b70cdfdfaa1783781a7bcd` |
| v1040 | 2026-11-05 | pro-en | `0935c8b29be55e1b2a1597b557a1e1c03031e13957bf54700cf41899c2468027` |
| v1040 | 2026-11-05 | pro-de-kanzlei | `7b369f3d77d9bc04a26bbb5c9a560959599b3c8887b92c20b04f16c8b30b515e` |
| v1040 | 2026-11-05 | pro-en-kanzlei | `dce30afe1e1a4ce2df21f5754d7cf560fc695d661bb0eafbbc8d86e21bdee6d2` |
| v1040 | 2026-11-05 | pro-de-steuerberatung | `6b2e5acb0532518d1ae9dd56386e7338385f748900ba4bc60611095e6a356ed9` |
| v1040 | 2026-11-05 | pro-en-steuerberatung | `52df3004f55295ec5d6bd05c26d3dafe34e69bfdee2512f6887bc47d5b333847` |
| v1040 | 2026-11-05 | service-worker | `351ff334321dd3735144e7462e3a179d85d3d0d428d89f73b141e007b15b287c` |
| v1007 | 2026-11-01 | kern | `1d1669263ed61deaacb9f1f0d9be9ca4c2e795bf816f6aa6839c6c4fed91143e` |
| v1007 | 2026-11-01 | privat-de | `0d4873233052cd0d449cbcc8548feafa4d0e4f236453710ad81dc7639f380419` |
| v1007 | 2026-11-01 | privat-en | `4bb83732bd69604ac4423e9adba637fd306adae881a9ff64cda2f5a7837f35a5` |
| v1007 | 2026-11-01 | pro-de | `6d0650903bec2a8dbe014296af31b8153264711096f63d4b1ed82c635cee9d6a` |
| v1007 | 2026-11-01 | pro-en | `38963bca2bca14547025a68465278ae0e0f54a11a9ed7c832221da5f09a3e0d4` |
| v1007 | 2026-11-01 | pro-de-kanzlei | `c38ca6ca1cc45418b0baf398dae41e194edec62a0c35bcc1a3144a69565fb341` |
| v1007 | 2026-11-01 | pro-en-kanzlei | `f11974505700090dbbd0900086f4919de31c8ae48a532203ad148c5de836e21d` |
| v1007 | 2026-11-01 | pro-de-steuerberatung | `b40fb8f8460a37ed0d7cf0183eea164f3e69fb83768f56fa5392e91aae281963` |
| v1007 | 2026-11-01 | pro-en-steuerberatung | `7006061181be97bd098a2b3e8d6bb301e4d83db08f6a768f691936fea2279887` |
| v1007 | 2026-11-01 | service-worker | `cdf71f6902343666bd5f65e7901fef7e12c67c685d8b62999c4c2d20501b683d` |
| v956 | 2026-10-28 | kern | `b8df75c22ca5392ea1d059d4648b103ec04d49e46727b13f4dbcbcacea40e49e` |
| v956 | 2026-10-28 | privat-de | `ceed42da540319967b84b7539bef2a2d78e472838594c4cba17e60a3c44620b9` |
| v956 | 2026-10-28 | privat-en | `5a94ce54c204d609b74cb18ae5c54c3cd28354c8485b90589eb6ee9e7d184277` |
| v956 | 2026-10-28 | pro-de | `f879cac2da10a08d6bd9cbc600b54e1f78f78a496c5107c5ceb0a04479ca8ead` |
| v956 | 2026-10-28 | pro-en | `b7c174fb60541e8b5a57acb759385becf1be0adb3a61a6d64e6e517ec0504508` |
| v956 | 2026-10-28 | pro-de-kanzlei | `5141c94f6e9481a3645adc5b0c489f322d6968d2356bedc946ac39b8109f799c` |
| v956 | 2026-10-28 | pro-en-kanzlei | `7e5e90cb14e33d704d6de662ce55198ea112771b18cf71ade5477eebd5435a72` |
| v956 | 2026-10-28 | pro-de-steuerberatung | `0632993bef06f510a48bf1a1ce898e34dfea0d5b738694684c29a44de101007a` |
| v956 | 2026-10-28 | pro-en-steuerberatung | `97704cb71d78f4d8c066bafb3ed09c9b4a2af802ebc5079b516ed258e8228e9f` |
| v956 | 2026-10-28 | service-worker | `a2d1770ca10c9d30f66c7f568e217a3d8f0e236ddd6b4509b9f85f87192285bb` |
| v955 | 2026-10-27 | kern | `6ba31b051532a1047687901f2fa0a26e2dfd5ee45ae84504d1fe70e209c9440b` |
| v955 | 2026-10-27 | privat-de | `fa2a6e19f3d4cd1423c98bb33f3ef0b599abaef7b6c4bfbcf68356931cc336e0` |
| v955 | 2026-10-27 | privat-en | `cda885e969d4c724a662401efb79a7c61dcf532fc61ec2bb1baa0da295f9f599` |
| v955 | 2026-10-27 | pro-de | `a4ea2b1b236579e99db880f6d579b4fe65e5db616b8d6fa2a1c8149c787fff70` |
| v955 | 2026-10-27 | pro-en | `867b2d1c9c3898f8c14508c50525b82378918d7f9da286230d3d96610cd8d96e` |
| v955 | 2026-10-27 | pro-de-kanzlei | `106fef2dce524279a202dfb48e657255915e75b628cda80f3623a18cdd7ee1da` |
| v955 | 2026-10-27 | pro-en-kanzlei | `687b99e40ad61ffc2d92e09b65f058808bcceaf70fd184720270159fd282daab` |
| v955 | 2026-10-27 | pro-de-steuerberatung | `9ab6049eb4d7dcbde271304cc00b443ec0e1018ae4f5e40e85f87d3ebe0a77d5` |
| v955 | 2026-10-27 | pro-en-steuerberatung | `65b9a9ef2fdb94bb4837ad4e9cdec0c9aaf3d5237c50aa98b1a43a309c6c08dd` |
| v955 | 2026-10-27 | service-worker | `5bf7659dfb4b7e6487f77d38d5ab9a95f7fbe566290f9e8510e04fcc88b97ec6` |
| v952 | 2026-10-25 | kern | `7ae8b095626fb7c96676e3be5b39d5a1bc9e94b445e9129727fce918d652fb10` |
| v952 | 2026-10-25 | privat-de | `3b908fccb037c0396cda7f64a0ca5fff0ba58dffbb437b22624b883720d88a4a` |
| v952 | 2026-10-25 | privat-en | `edcb93ce339fa3722057905fe30466f96500f33c97d7016365d6b586115db05a` |
| v952 | 2026-10-25 | pro-de | `4a3375f0ddd7f6ae7c0ae5e31b61116015649b1bd4db63b2f301f10cd823107a` |
| v952 | 2026-10-25 | pro-en | `acf1f60c9f14a59dba9ca8f705d3da393247a4e2d98cc08f9f8524142a4c1a5c` |
| v952 | 2026-10-25 | pro-de-kanzlei | `13e53a88d84f6e6e39af061d8157deac82c4f7684cb80c8066b18840668afecd` |
| v952 | 2026-10-25 | pro-en-kanzlei | `4cb194aa57e5e34340e5a96e1cd2211a7ca07b0ef77852bee041ae9684b7a2e2` |
| v952 | 2026-10-25 | pro-de-steuerberatung | `4eb1a31c030248217f438dcf7ca7b1953006350cd893b90535e5a96cbc24713d` |
| v952 | 2026-10-25 | pro-en-steuerberatung | `4484023bb6b500bb8ddd8562c7f9eaa2098cdcd174c355afc498d3d9ad93e044` |
| v952 | 2026-10-25 | service-worker | `443e3e651217e88d8ba2e416ce36e09f335b33c026558851ca64aed790c125b6` |
| v943 | 2026-10-21 | kern | `ee0ce528129fd91fb4c95fe99eeb0c9568cb236c0198f3cba5acaeabd7553789` |
| v943 | 2026-10-21 | privat-de | `83504686425cdb30dc879f2418b0c9a26935fa0b41a7bb509d8069580e1c5d13` |
| v943 | 2026-10-21 | privat-en | `c3d96113ee414f700b64885271673bfe0afc1e75bd14ad67ad736512e14dfb52` |
| v943 | 2026-10-21 | pro-de | `b85849aaeb4f8b538db1455dba0652ed26c6b7c6d26c7022640604ebc8c6df25` |
| v943 | 2026-10-21 | pro-en | `53d11500d744a710dd2ab933fb5e12c31e753a96f98a43ac54878539f8bd89ce` |
| v943 | 2026-10-21 | pro-de-kanzlei | `16381aadcbef0df1891b26d453350aaaef21a8d619eddc35ad0d3b5ad0cf0ca3` |
| v943 | 2026-10-21 | pro-en-kanzlei | `57974d1c1e32fbcd029ee403670b3b7b1f5459c7f6aa14bed1a51d658baf9153` |
| v943 | 2026-10-21 | pro-de-steuerberatung | `75380c1bbb56c765d028e8c79720a8aafe9943eff6fc3911e5ae717f7c785692` |
| v943 | 2026-10-21 | pro-en-steuerberatung | `2efe5c2259556464d1357d5a3df334689707ccfa33f6ec1cc20a105f107ed1ca` |
| v943 | 2026-10-21 | service-worker | `f9e69a25f48f35e4f1f92eea5879f4505b6f01c127431634d006267c05a68005` |
| v937 | 2026-10-20 | kern | `4a57f0857501c5d2f2cc109cec0e20fd39afdb6d2137934631e5e28dcd1c9567` |
| v937 | 2026-10-20 | privat-de | `da2f841913198e68a0a1c6bb2ab31720b6742d80a31e05bf8c7c996874ef9560` |
| v937 | 2026-10-20 | privat-en | `9efd621647e172fc73b80266d8764bc8a684fa6eecedcb195a403eb07d607117` |
| v937 | 2026-10-20 | pro-de | `82d78bebd8b6b15b4a1d73d316cc2c5ea176f70da92b205642b2569b5d5c07b9` |
| v937 | 2026-10-20 | pro-en | `4bae44b3a4fd1217183db317b64f931a10938f6b270681a85b577037319dafe6` |
| v937 | 2026-10-20 | pro-de-kanzlei | `3e91406d7defb09211073e4828ebaa2739164542bba85a96e19e26900a07d12f` |
| v937 | 2026-10-20 | pro-en-kanzlei | `ad02c3a21e4f78ea28ed0e3e3574aa75095945bab77d9725944c0a1f1fdc7159` |
| v937 | 2026-10-20 | pro-de-steuerberatung | `09059bda2eed1a6cad089dcd1d060e603e461b1f77fd3652a3ec3ccdbd4cffc2` |
| v937 | 2026-10-20 | pro-en-steuerberatung | `f32ad6c2bb0959c9328d689f5d044de3dc071d8b443bb93d68390cf2604db1e6` |
| v937 | 2026-10-20 | service-worker | `107eaf08786261d3276492bdd90e8a35c2c7c1e9ff85631b4370a53b6c5fcd3e` |
| v933 | 2026-10-19 | kern | `b913b6fde46a28d43d5888e093ca1908bdf871cb80939ab28d54dd5b7b54ed64` |
| v933 | 2026-10-19 | privat-de | `b3cf33de46229c3016bb7975b82d97e1b3867577eb3ca84e02596e54e2175b5a` |
| v933 | 2026-10-19 | privat-en | `b406a1a06f02661cb95a665673126e2613adc4ffbfacd5acd49e1a501aff7c39` |
| v933 | 2026-10-19 | pro-de | `1505562065bdd1c302d8b8af093703edf79a00885f152bf0e67cf31036e3b04d` |
| v933 | 2026-10-19 | pro-en | `f251cf0a081607bf2f732f75200f29cfbafb1bd21d1eb3332ea34596b9d404b9` |
| v933 | 2026-10-19 | pro-de-kanzlei | `1659e492d2faad4ccfcdb3e53356a0f099268c9c4f71cc7320c704d058eafaa8` |
| v933 | 2026-10-19 | pro-en-kanzlei | `8d47cddfd32f1b5afe16b08acfa0a772f04c3627a8f3dead2b55d349800dbcc3` |
| v933 | 2026-10-19 | pro-de-steuerberatung | `d08a49f160b7ff0a954d31ee08e7c6b23c9e9ed5f222ad4d31a7ec1435eb1344` |
| v933 | 2026-10-19 | pro-en-steuerberatung | `b33ca7b01455ce51a6a7cfa3889751dd0aab33ec60a14fe11a45a5615abd7d1a` |
| v933 | 2026-10-19 | service-worker | `9bd5c76ea6b5d4aaef63e992ebafec0fbca2741621958c1bb03d5b298628dd8e` |
| v931 | 2026-10-17 | privat-de | `a70d0c51129b662300dc80ceb618f53986035dc25dc795416fac111e4d1ec477` |
| v931 | 2026-10-17 | privat-en | `1dcc54b96b0b325157e91a0adb680b5a16582c65917ae13b15c967a4c45fdc58` |
| v931 | 2026-10-17 | pro-de | `16aa33307da25c90bd8550f49e599ea02e82421cfaa33be62b54b6933714785a` |
| v931 | 2026-10-17 | pro-en | `d00db137d6a441e9a009906292d58cca761a3f87a62b44b9156940b38a1d7c07` |
| v931 | 2026-10-17 | service-worker | `96120714b84a3593aab2987cba8e3558b12efddce205ea45e4757d3af6fd327e` |
| v930 | 2026-10-16 | privat-de | `7ef3f3cda0f7f6f52c093f15b2c10aacf08e71a0755b4c130f36d1645f560c46` |
| v930 | 2026-10-16 | privat-en | `2e6410dbd26e6d47b303b8299bc392463ada51f87f537a0b9ff4142fb968c9a6` |
| v930 | 2026-10-16 | pro-de | `812b9ba48389c0bdcb23e3b87dee692c82057b8cb5b9ab99003400511fb3ac60` |
| v930 | 2026-10-16 | pro-en | `93bab5bcdfcf7162da98f8c132e6886b63ba686f407f9a9699fdd453d92ecdf5` |
| v930 | 2026-10-16 | service-worker | `e76e8d1cc5485c4540e225f2fc03fcc092f1b67d28e1c8f89aaf3564498fdd36` |
| v929 | 2026-10-15 | privat-de | `b378f160f2b8acd1d5e900eaa74335e7e7dc163307551d35cc136fdf2b2cde98` |
| v929 | 2026-10-15 | privat-en | `28c12904131e7d325a6ccf74a6a8563e349efe08085af82aa8ca02de93a4c899` |
| v929 | 2026-10-15 | pro-de | `52c89c8a209fb71b31268b56f4bc69e7f0932796b9758146060fe81f69f6a00a` |
| v929 | 2026-10-15 | pro-en | `00b3458b8b342ac212c5867c60d5c06f354978cd0fefdce39f78a5950496c1b1` |
| v929 | 2026-10-15 | service-worker | `550bc76f3151905751c9e7498550f938f75f1dd1de3df9092964905e1f03a187` |
| v928 | 2026-10-13 | privat-de | `51f5a7d716f340c55d4e8a994d02293ae8839ddc803339ab94558af7afbde999` |
| v928 | 2026-10-13 | privat-en | `88c6a14c553f4a3730c802a1f0e4ee17e0449b362459c88a9a7246aabb3acc1d` |
| v928 | 2026-10-13 | pro-de | `e645ca3afc1682279664a58c1f41e336db0d7f9675fa5767836226a6d46b4c8e` |
| v928 | 2026-10-13 | pro-en | `5feb5a6c34512656b6f116c0af48daa7a74487c66ee1d3382dfcea0cbf440a4d` |
| v928 | 2026-10-13 | service-worker | `3201e408b146e72ac8f471c40a3ff891645ab27c0c7ca96c53d6f9569ff89252` |
| v927 | 2026-10-12 | privat-de | `afbf811950c330325dabc1f069ce9e13dd876a809f651c7c6373f1f78b1c4431` |
| v927 | 2026-10-12 | privat-en | `04f841ea9af020cb5c93c8083885775ea0fa6414ff0463069ccb934db0ab0b12` |
| v927 | 2026-10-12 | pro-de | `4504c187af109cd1e2c32264e806ed50b790db1102544b5b7c04698ebea791f6` |
| v927 | 2026-10-12 | pro-en | `fb8e8714ef4fb1fa0c7448b2407df15d4facbeb3dc2197daea5c39ca50d62c99` |
| v927 | 2026-10-12 | service-worker | `06f842f54927116a9da9492c5226e90405f851b3b123c447680842a39ef5512b` |
| v923 | 2026-10-09 | privat-de | `7cbb6f58bad4e58c65ce9b9b2dec0b3c13321adf21780f573364634ed5932b65` |
| v923 | 2026-10-09 | privat-en | `4c05ed6f0c17574c8ea3d7e0b687f502813fbb671bc201fa179cc1543d7cd868` |
| v923 | 2026-10-09 | pro-de | `5d605477e961ef76687eefae5efc725476f054bcfd38e8083df91c5eed8ca7ba` |
| v923 | 2026-10-09 | pro-en | `e2236317e66433ec58babd64d8e9bc6b2f5ee2f50c42198e9f6010b419505c28` |
| v923 | 2026-10-09 | service-worker | `030f719a28db3ae14bccf1ed99ea509e96f4cbb97804ea2d853d2eb7102359d7` |
| v922 | 2026-10-08 | privat-de | `c3ee437f62a8598033f88f4d67b500faff47c6e7fc12698f2a68fbdf92760a22` |
| v922 | 2026-10-08 | privat-en | `bd34a33d8f70933b7257a45ad56cbc9bb0724157c1869b5262ae5080ce61336a` |
| v922 | 2026-10-08 | pro-de | `e78a00d13df04cff19496857d89ea625e8957391dbd4ce12b8104f661ec3340c` |
| v922 | 2026-10-08 | pro-en | `a5cee8dcf2a3f162fc94211a8f4ef99d8c02863fbf97a599fed91a1ec1fb295d` |
| v922 | 2026-10-08 | service-worker | `92ea09ea25fc7885cf7f66b5ba0839eb1a64dc43e7e220d9deae4de16362b210` |
| v920 | 2026-10-06 | privat-de | `efe6aae32a07cf216166f2c63616c530b1b3d0e0da4ceca2ff82c45a35b81aa3` |
| v920 | 2026-10-06 | privat-en | `9ae22072a832c14a08a434bac1408b0a2a9044b93acaa8bca99b40b295467bee` |
| v920 | 2026-10-06 | pro-de | `c04dfbce206cc78e2f1ca3ebb3d85f895c19a917e84ea6f7b4848bc0ae2e19ed` |
| v920 | 2026-10-06 | pro-en | `2c64c9048a0b2c6fa1d23f4a9e5206d2cb35d0bb6cb38e94365d4fc71fd06a95` |
| v920 | 2026-10-06 | service-worker | `e4de514f0811796b5ff31f11a164eb77b16310349fb66957efc78c512077a160` |
| v919 | 2026-10-06 | privat-de | `08dece201af9269871d947e86cdaca25c2ce63b282111f7600553e6dbc470c03` |
| v919 | 2026-10-06 | privat-en | `5e2df156697dc73cf5261c22bb38d3cd49a09bf71fb18cd3e5c0f15c2bf07caa` |
| v919 | 2026-10-06 | pro-de | `207451cd622c350d65d2c75d765f47b443575312ee6852a2b9662d2a667e68de` |
| v919 | 2026-10-06 | pro-en | `fe3e428de66b63e26e5d07ea52fff561e9faeb6a787fd7662a16263ec0befe75` |
| v919 | 2026-10-06 | service-worker | `765c01f98504a7d1d32f347014d12026bf676c0640af7af4d9c1df983a1b5732` |
| v918 | 2026-10-05 | privat-de | `21cdc5e02fb006b7b9ebb2af08a1191915b134d3ee2fe93491cb1b61d759c329` |
| v918 | 2026-10-05 | privat-en | `30158d8c20ca157b1dcafea06b400b5702fd836018b3655639ce7656e4db99df` |
| v918 | 2026-10-05 | pro-de | `be8c37737088c2fd66f404d7bde3241faef8c5ee5f8564ea85d91590de8a8f44` |
| v918 | 2026-10-05 | pro-en | `2923de4091fc0406af56465abbc2d76df1d8c53ce2f3c65192f207c07f3c56e3` |
| v918 | 2026-10-05 | service-worker | `d46de370966378eba3a7102d22bff68756e54c67f52ebdd11a4c0098ac0b3864` |
| v917 | 2026-10-05 | privat-de | `7b4da224e217f58c5fa86d2580c6104ce413d498050ba97a49a92d1754de3aeb` |
| v917 | 2026-10-05 | privat-en | `1854cf1ac546703caae2d56e12b2910468c1b2f4e9a9aefa69ae357a9fdffd61` |
| v917 | 2026-10-05 | pro-de | `2ec3beab914cf641e8cf3288ae093659146ac57d28f2e7fb629dbe8697fceee1` |
| v917 | 2026-10-05 | pro-en | `0d356fa91307a69d430e2f74697aa64afd487265bf9f304f10c4a845604ba686` |
| v917 | 2026-10-05 | service-worker | `0be20aa9e76756ce256e4da0f1c1c82edb511281ed1b8832edf8a3561f6c26bd` |
| v857 | 2026-10-02 | privat-de | `f11cc3684befcaf09e177ea3f2e83e7879cc02946130d77748cf983785275df1` |
| v857 | 2026-10-02 | privat-en | `a0e70742a17528bb43e0bf5cb53ad77af3a97ee3448f1727dff52a0486fbb390` |
| v857 | 2026-10-02 | pro-de | `b109a1d3414e2210121672c672f2f93f14b048f777103338be74c0d03c5b06c1` |
| v857 | 2026-10-02 | pro-en | `fac77cbeb6b54e7f2d0db8cb82264bf7e04a1febd28337ab188b62d0287a4a2d` |
| v857 | 2026-10-02 | service-worker | `e93f4e73fab1424518bb2a8bb2ee975c4e5ddb4007d5ef1f1b00e7791ef58955` |
| v843 | 2026-10-01 | privat-de | `a88b5a6df29b51d87bde562cd57dd1e7da0130ad6bddc7ee1fbe78abb6590a01` |
| v843 | 2026-10-01 | privat-en | `f2e3e713def32b062cb0d83bbafa7446353891c81abda8ef662248c3d34a1e97` |
| v843 | 2026-10-01 | pro-de | `a57c1c84968a083ddffcf335d837b463d11d53a833dff48e9c3ead3fb1e26a26` |
| v843 | 2026-10-01 | pro-en | `72cb0fe905617d913754c18ff5c5b4458184471f7797c451d3fcd7c86311922d` |
| v843 | 2026-10-01 | service-worker | `f50bed89b6a50be4dd9c09e3d2fe850f1798a2825ad2fb7f195359cd6fa6492d` |
| v818 | 2026-09-28 | privat-de | `7e77c01ee4dd0f4bfda5c305a3dd19b182939e483bae863a97d93c32c2b57585` |
| v818 | 2026-09-28 | privat-en | `91d3e2f53d19b8eb874a6be655c9027ce189d4fc692adaec6621438a4d0a59ba` |
| v818 | 2026-09-28 | pro-de | `55ef0fd9eb80034bbfeff05a5bffeb25645cd875d85f9cd93fcb176ec21ea8b3` |
| v818 | 2026-09-28 | pro-en | `23c1a62c18a3c714a2e777406adaf25eee46286ac5ad62d94443999f14425b65` |
| v818 | 2026-09-28 | service-worker | `94a9223685da5fe34575643362208c2438e7214baf437e5bd7d567c181e7305a` |
| v811 | 2026-09-27 | privat-de | `fd1803cbec8edbb7f234635f035b72eb3b77f52ceb3078acb9bb5b78fb62dbdb` |
| v811 | 2026-09-27 | privat-en | `bc744254b11d361b21eedd2d19688df3e4669b60d1807df5e48ee980a4b7e493` |
| v811 | 2026-09-27 | pro-de | `8652aa6029865a2f69dedaf01ff46fbc4ac05ca054421eeeb11a03879d47d8df` |
| v811 | 2026-09-27 | pro-en | `cd7d733c9b8b71aac9f7f1651554e21e2ceaa7df67c2b06e9f337f83b8e27734` |
| v811 | 2026-09-27 | service-worker | `8672c78ac02ede65386c6fe89651465727035b290d5f77f4ff217f021bedd261` |
| v810 | 2026-09-27 | privat-de | `542e84347267e071503d5e2bd07cf03c491f199fe995b1faf2f6219877bf3be7` |
| v810 | 2026-09-27 | privat-en | `e171f2dddc70d77765bc0a405e079d4bb8e4884ad519bfde9816eebbfbe9c513` |
| v810 | 2026-09-27 | pro-de | `a70fd70673e87b92cad8757b07a7c5c10c8ad1de38f1f72fce309fe0fb251cda` |
| v810 | 2026-09-27 | pro-en | `c8d7cee2bbac72cef77e2cd55d4c4186a55e275904e43a52931dad7e83a6fb1f` |
| v810 | 2026-09-27 | service-worker | `1b9b0c9603c987878dc9cf35ac384c15db0fa61acd95bf20a3ab9fd835ddc48c` |
| v806 | 2026-09-26 | privat-de | `eb749e45f996d48d9f5df1981ab11b8ddf53ff4a1ccb10d7ee315823d5cfe2ef` |
| v806 | 2026-09-26 | privat-en | `a721df6a6c9a5c57acda2fe863ce2cc4f83d6b3fa4c8f5237514af4a00c37659` |
| v806 | 2026-09-26 | pro-de | `44926816d04e3cd288b1f8ebbe462c6cd48d330b2218e35da5d870d3f9e43653` |
| v806 | 2026-09-26 | pro-en | `4de2bb0bbe38b0ad25299a1ed3460c202e42ccc9e6bec358ac630ed67068f286` |
| v806 | 2026-09-26 | service-worker | `96f199671c2bcacd412842e4907a0b9fd859bf7e3f2bdf38fcc085b62239f969` |
| v805 | 2026-09-26 | privat-de | `e84a2b356d4c33c17f63b730812164d8bbf843e42e29d25fc343e3410a178329` |
| v805 | 2026-09-26 | privat-en | `a6245892a75465b6e6d247af7b90ec07605f17445428ea64689801b4aa429cff` |
| v805 | 2026-09-26 | pro-de | `2be3d2cc8f0cdf04d069508cac06436b076595a7df3f891b7999baef040feeef` |
| v805 | 2026-09-26 | pro-en | `6202e4f7049d2d81a06845157938131b73f79ba2a967b9efaa5f35ea808bd3d7` |
| v805 | 2026-09-26 | service-worker | `286871f3aa43e6c75176e1c4858253bce519c8742ca9a7c6d333e9255c158e60` |
| v803 | 2026-09-26 | privat-de | `0f416995dc1431fa70672d8fcab9faab857d59db664ac981ad71d2c2ad95258f` |
| v803 | 2026-09-26 | privat-en | `9ea955194c8d5d554af0bf30ff36ff7edd95aab755d59c003e9f7b46fe61ec55` |
| v803 | 2026-09-26 | pro-de | `8e89e0aa6a1bcb614e87b521a5f9baf44bca91cd9c0e45ea2642a434c47a0846` |
| v803 | 2026-09-26 | pro-en | `44dc10141cf6122e175c178e98e1af290b1344ea83814bcfbf2f99baa1883a0a` |
| v803 | 2026-09-26 | service-worker | `ee09ce994e3e623c5fa0d87e995b27ca55da5b55009ec6638d99003c5e25cc6c` |
| v800 | 2026-09-25 | privat-de | `5a701140bdbc4e8d18ccdef56328a03889ac80421790393407aee9a20d780bf3` |
| v800 | 2026-09-25 | privat-en | `1a892b0307896ad34d4460d13bae12dfa285162109add37f7718a673fd29e379` |
| v800 | 2026-09-25 | pro-de | `cf4da52aa9b720e85136724dc4ec040e194b3d7827360ebfc2ce9c2fb7520999` |
| v800 | 2026-09-25 | pro-en | `484ad3a71f6887fb3a2deab68d5e63e9dcf8325579e558d018399ba8795d109c` |
| v799 | 2026-09-25 | privat-de | `cbd6f811d250d24732055ccf6dcd80bcafca9fa3274567470d67994707503f1e` |
| v799 | 2026-09-25 | privat-en | `1346da2b5b27df94b8710335d6dcc9df6fb178f1ddd1a5de14d9385daac7a61b` |
| v799 | 2026-09-25 | pro-de | `d6f050ebb19bc4e041f0938e1792bae939a6931e3e2f7ca3cb8c8d4eebae2809` |
| v799 | 2026-09-25 | pro-en | `7bb1d064d476411cc28a74e44d317db55121178d2c076fee7c3830da12c2eaed` |
| v797 | 2026-09-25 | privat-de | `5270ed989c253674c551de48b76d84decaba98dd2beaa982a9588be00308b188` |
| v797 | 2026-09-25 | privat-en | `4e345b2349a7df62812d33af839e9de1c6ad2df00799e8fbc854148940c39fa3` |
| v797 | 2026-09-25 | pro-de | `a929e48a7bc6172e29587fa6dd2d20af0c3c48d91b26331cc039e40a9e168bb1` |
| v797 | 2026-09-25 | pro-en | `28e37ea2b6920ca813e88d4b05c151089e260fb2a94692ee784195456d81ea11` |
| v795 | 2026-09-25 | privat-de | `53f288ee0ef7b541d94c6180714d776fa10a4d451117112466b9318d98580af6` |
| v795 | 2026-09-25 | privat-en | `919119ea1cfe665543120bf62ac1c5ac737fed332240a8cfa057e1d335c64d5b` |
| v795 | 2026-09-25 | pro-de | `20afde982a13a81062103855e0041e00909639b4fb7137c7c22ebee55be685a0` |
| v795 | 2026-09-25 | pro-en | `bdc820acd62ea356b3e0aebaf6b9c0805e6635d9bdf7973ea391b4f87ea75d3a` |
| v794 | 2026-09-24 | privat-de | `6ae360c37f62487cd146a69f13af2601f80d3b7055ae988547d80484b5b18d18` |
| v794 | 2026-09-24 | privat-en | `839fb82e5023f7f5f206eadae9605919c5197085f76d0e97fd1d690db55189e3` |
| v794 | 2026-09-24 | pro-de | `57311fce208ef78e5ffd287306f96a0aa6d13e712406061146fa01bd304093a8` |
| v794 | 2026-09-24 | pro-en | `ad1118df4bf754509b33e722eaa794f2685d6aad09020b9c367980c0b5130695` |
| v792 | 2026-09-23 | privat-de | `53741a3e7ffb281c0b9a3bd165d2dd01e304546d70686fae67a15618bb6494c1` |
| v792 | 2026-09-23 | privat-en | `0e61a15c092f724607362ee74517ba99bc4c5a7d8ab9ee2455e8cb31ce42a678` |
| v792 | 2026-09-23 | pro-de | `b890a5b12137a14f903c0a1462e1699925fcd63d4852ca1f77f29ad69f2d3c25` |
| v792 | 2026-09-23 | pro-en | `8be191767b29bb0e2d5ee0c1efff50cadcf7c3c0daa88c37a1f0efd597926512` |
| v787 | 2026-09-23 | privat-de | `9b858ff1ec3f265eca142fa2a912102a45a8dd775ddce4e90a3050cba5c15027` |
| v787 | 2026-09-23 | privat-en | `0530cafd1c74e1cba40f2f75685a86493f399fb07cd8d764b6a4165ba095b5ef` |
| v787 | 2026-09-23 | pro-de | `32ff70451fac95ce76bade49f1865f0c78f28830bc40c597ecb802a33c9c3bbe` |
| v787 | 2026-09-23 | pro-en | `c556eb95a7e42f49cb4c70c50e5357e72cdd328c4c82f333fc364440546fa564` |

<!-- fassungen-register:ende -->


---

## 9 · Krypto-Parameter

Die Tabelle ist aus dem Code erzeugt und wird bei jedem Commit gegen ihn geprüft. Sie beschreibt den Stand des Repositorys.

<!-- krypto-parameter:anfang — erzeugt von tools/krypto-parameter-tabelle.js --build, nicht von Hand ändern -->

Die Zahlen, Längen, Namen und Info-Präfixe in der Spalte „Wert“ sind aus `vivodepot.html` und `vivodepot-lesen.html` gelesen; die übrige Beschreibung und die Spalte „Entscheidung“ sind geschrieben und werden mit derselben Prüfung gehalten (jede genannte ADR muss als Datei vorliegen). „Auflage: externer Review“ heißt: die Entscheidung verlangt vor Produktivschaltung eine externe kryptographische Prüfung dieses Wegs; „externer Review empfohlen“ heißt: sie empfiehlt sie.

| Angabe | Wert | Code-Stelle | Entscheidung |
|---|---|---|---|
| Passwort-Ableitung | PBKDF2-HMAC-SHA-256, 600.000 Iterationen, Ergebnis 256 Bit; das Ergebnis ist nur Eingangsschlüssel für HKDF | `PBKDF2_ITERATIONS`, `deriveMasterBits` | U2-ADR-213 |
| PBKDF2-Salt | 16 Byte, zufällig, neu beim Anlegen und bei jedem Passwortwechsel | `depotAnlegen`, `_passwortWechselKern` | U2-ADR-002 |
| Depot-Schlüssel | HKDF-SHA-256, Salt 32 Byte je Depot, Info `vivodepot/v3/depot/` + Depot-UUID, AES-GCM 256 Bit, nicht extrahierbar | `deriveDepotKeyV2`, `SUBDEPOT_CRYPTO_SALT_LENGTH_BYTES` | U2-ADR-002, U2-ADR-016 · externer Review empfohlen |
| Verschlüsselung | AES-256-GCM, IV 12 Byte, je Verschlüsselung neu per `crypto.getRandomValues`, Tag 128 Bit (WebCrypto-Vorgabe) | `encryptData` | — |
| Krypto-Versionen | [3, 4], in Kern und Lese-App vor jeder Ableitung aus einem Depot-Umschlag geprüft | `KRYPTO_VERSION_ALLOWLIST` | U2-ADR-149 |
| AAD (Version 3) | `kryptoVersion`, `iterationen`, `kdfTyp` | `_AAD_DEPOT_V2` | B16-ADR-085-Nachtrag |
| AAD je Feld-Einheit (Version 4) | `kryptoVersion`, `iterationen`, `kdfTyp`, `depotUUID`, `adresse` | `_aadEinheitV4` | U2-ADR-149 |
| Feld-Einheiten | je Einheit ein eigener Inhaltsschlüssel aus 32 Zufallsbyte, unter dem Depot-Schlüssel gewickelt | `_einheitSchluesselNeu` | U2-ADR-149 |
| Feld-Adressen | HMAC-SHA-256 über den Feldnamen, auf 16 Byte gekürzt; Schlüssel per HKDF, Info `vivodepot/v4/adressen/` + Depot-UUID | `deriveAdressKeyV4`, `ZERFALL_ADRESSE_BYTES` | U2-ADR-149 |
| Signaturschlüssel je SD-JWT-VC-Ausgabe | Ed25519-Seed aus 32 Zufallsbyte je Datei-Ausgabe, nirgends gespeichert, nach dem Import überschrieben | `outputKey`, `keyFromSeed` | U2-ADR-457 (Nachtrag 02.11.2026) · Auflage: externer Review |
| Signaturschlüssel der Halterin (alt) | Ed25519-Seed per HKDF, Info `vivodepot/v4/halter-signatur/` + Depot-UUID; ohne Ausgabeweg seit dem Nachtrag 02.11.2026, Rückbau mit der nächsten Festschreibung der Krypto-Hülle | `deriveHalterSignaturV4` | U2-ADR-457 |
| Signaturschlüssel je Stelle (Antwort) | Ed25519-Seed per HKDF-SHA-256 aus dem Antwort-Seed des Depots (32 Byte, Inhalt des Depots, nicht aus dem Passwort), Salt leer, Info `vivodepot/antwort-schluessel/v1` ‖ 0x00 ‖ Domäne ‖ 0x00 ‖ Länge (2 Byte) ‖ Kennung der Stelle, bei einer ungeprüften Kennung (`unsigniert:`) zusätzlich ‖ SHA-256 der Anfrage; signiert jede Antwort, solange `ANTWORT_SIGNIEREN` an ist und der Browser Ed25519 kann (sonst `unsigniert: 'browser'`) | `antwortSchluesselJeStelle`, `derivationInfo` | U2-ADR-501 · Auflage: externer Review |
| Fach-Tür (Empfängerkreise) | PBKDF2 über das Passwort der Empfängerin mit eigenem Salt, danach HKDF mit demselben Info-String wie der Depot-Schlüssel (`vivodepot/v3/depot/`) | `_fachTuerSchluessel` | U2-ADR-156 |
| Fach-Zugang | der Fach-Schlüssel wickelt nur die freigegebenen Einheiten; für die übrigen stehen Attrappen gleicher Länge | `_zerfallAttrappe` | U2-ADR-156 |
| Wiederherstellungs-Hülle | Code mit 27 Stellen Crockford-Base32; PBKDF2 (600.000) mit eigenem 32-Byte-Salt, das Ergebnis dient direkt als AES-GCM-Schlüssel (IV 12 Byte) und wickelt das Ergebnis der Passwort-Ableitung | `WHC_STELLEN`, `_whcFrisch`, `_whcEinwickeln` | U2-ADR-430 |
| QR-Übergabe | PBKDF2 (600.000) direkt zu AES-GCM 256 Bit, ohne HKDF | `_empfaengerQrSchluesselVerschluesseln` | U2-ADR-156 (Nachtrag QR-Übergabe, 04.10.2026) |
| Einmalpasswort (Lese-App) | PBKDF2 direkt zu einem AES-Schlüssel, ohne HKDF | `_angDeriveKey` | U2-ADR-062, U2-ADR-153 · Auflage: externer Review |
| Antwort als JWE, Einmalpasswort | PBES2-HS512+A256KW, PBKDF2-SHA-512 mit 600.000 Iterationen | `_jwePbes2Schluessel` | U2-ADR-449 · Auflage: externer Review |
| SMART Health Link | JWE `alg: dir`, A256GCM, zufälliger Schlüssel 32 Byte | `_jweCompactDir` | U2-ADR-047 · externer Review empfohlen (von U2-ADR-449 und U2-ADR-457 als Auflage übernommen) |
| Verzeichnis der Außenablagen | JWE `alg: dir`, A256GCM, `typ` im geschützten Kopf; Schlüssel per HKDF-SHA-256 aus dem Antwort-Seed des Depots, Salt leer, Info `vivodepot/aussenablage-verzeichnis/v1`; nur der Kern hält ihn, die Pod-Brücke nie | `_verzeichnisSchluessel`, `podVerzeichnisVerschluesseln` | U2-ADR-520 |
| Mindestlänge des Passworts | 12 Zeichen für das Depot-Passwort, geprüft nur beim Setzen und Ändern; das Öffnen prüft keine Länge, ein Depot mit kürzerem Passwort aus einer früheren Fassung öffnet weiter | `PW_MIN_EIGEN`, `pwGrundFehler` | — |
| Nicht extrahierbar | geheime Schlüssel werden mit `extractable: false` abgeleitet oder importiert; benannte Ausnahme: der Inhaltsschlüssel der Antwort als JWE (`antwortJwePasswort`), den das Einmalpasswort wickelt. Eine Prüfung der Suite sieht jede weitere Ausnahme | — | U2-ADR-026 |

<!-- krypto-parameter:ende -->

---

*Vivodepot GmbH · Berlin · security@vivodepot.de*
