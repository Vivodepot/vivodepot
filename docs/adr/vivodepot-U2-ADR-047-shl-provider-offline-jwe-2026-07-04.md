# U2-ADR-047 — SHL-Provider (Offline-Teil): JWE-Erzeugung + shlink:/-Payload aus dem autoritativen Original

**Datum:** 04.07.2026
**Status:** **Angenommen** (02.08.2026 offiziell angenommen) · vorher Entwurf · 04.07.2026 (Offline-Teil gebaut, Suite/Gates grün; Annahme + Krypto-Review = Produktentscheidung). Der Ablage-/Upload-Schritt bleibt bewusst offen. Nachtrag 09.10.2026 (Ablage-Adresse geprüft).
**Nummer:** U2-ADR-047 (verifiziert: höchste belegte in `docs/adr/` ist U2-ADR-046).
**Typ:** Interoperabilität/Krypto — SMART Health Links Provider (Erzeugung), Offline-Grenze.
**Bezug:** U2-ADR-045 (autoritative Original-Ablage — die Quelle des Klartexts) · U2-ADR-044 (SHL/xShare Scope, post-RC) · U2-ADR-042 (Lab-Modul) · JWS-Block (`d0541ea7…`, base64url-Helfer, read-only genutzt) · VdCrypto-Block (`8d31c678…`, NICHT berührt). Spec: SMART Health Links (VCI / hl7.org SMART Health Cards & Links, `links-specification.html`) · xShare-basiertes One-Time-Share (externer Vertragspartner). Spec-Recherche 04.07.
**Status heute:** gilt — Beleg `tests/shl-provider.test.js#[U2-ADR-047] JWE round-trip: dir/A256GCM entschlüsselt VERBATIM zum importierten Original`.

---

## Kontext

Der xShare-Vertrag verlangt „One-Time Share Smart Health Link Provider". Die Spec-Recherche 04.07. ergab: SHL setzt **immer** einen per HTTPS erreichbaren Ablageort voraus — entweder einen Manifest-Endpunkt (`POST`) oder, mit dem **`U`-Flag**, eine einzelne statische Datei (`GET`). Es gibt **keinen voll-serverlosen Modus**; der Payload wird nie inline im Link getragen. Der Schlüssel dagegen reist **im Link** (`key`-Feld), der Ablage-Host sieht nur Chiffre — er ist „not trusted to know the information".

Damit teilt sich der Provider-Weg sauber in **zwei Zonen**: (1) **Erzeugung** — JWE bauen, `shlink:/`-Payload + Schlüssel — ist **rein lokal** möglich (kein Netz, `connect-src 'none'` unberührt); (2) **Ablage** — die verschlüsselte Datei an eine HTTPS-URL bringen — braucht einen Host außerhalb des Offline-Kerns. Die Vertragszeile „the link is generated locally and never traverses a Vivodepot-operated server" deckt sich mit dem `U`-Flag-Modell: ein **dummer, nullwissender Statik-Host**, kein Vivodepot-Server.

Die Quelle des zu teilenden Dokuments ist der **autoritative Mappe-Eintrag** (U2-ADR-045) — das verbatim eingelesene, labor-attestierte Bündel (echter `performer`). Genau das erhält im Share die Konformität.

## Entscheidung

**Nur die Offline-Zone (1) wird gebaut. Die Ablage (2) ist eine bewusst OFFENE Schnittstelle.**

- **JWE compact** (RFC 7516): `alg: dir`, `enc: A256GCM`, `cty: application/fhir+json` über den **verbatim** aus dem autoritativen Eintrag decodierten Klartext (`_autoritativKlartext` entpackt die base64-Data-URL zurück in die Original-Bytes — **kein Neubau**). 96-bit-IV, 128-bit-Tag. Gebaut mit **WebCrypto** (`crypto.subtle.encrypt`, `crypto.getRandomValues`) — **nicht** über den VdCrypto-Pin-Block; base64url über die read-only genutzten JWS-Block-Helfer.
- **Schlüssel:** 32 Zufalls-Bytes je Aufruf, base64url = 43 Zeichen; reist im `shlink:/`-Payload (`key`).
- **`shlink:/`-URI:** `shlink:/` + base64url(JSON `{ url, key, flag:'U', label, exp }`). **`U`-Flag** (Direkt-GET, kein Manifest-Server); `exp` Default 7 Tage; `url` ≤128 Zeichen.
- **Upload/Ablage:** `shlDateiHochladen(jwe)` — **Signatur + Platzhalter, wirft** „TODO: Host offen, xShare-Klärung". `shlProviderErzeugen` orchestriert den vollen Weg und blockiert bewusst an diesem Stub. **Keine UI-Verdrahtung** (ohne Host kein durchlaufender Share).

## Begründung

- **Offline bleibt offline — an der richtigen Grenze.** Erzeugung + Verschlüsselung + Schlüssel entstehen lokal; der Kern lädt wegen `connect-src 'none'` selbst nichts hoch. Der einzige Netz-Punkt (Ablage) liegt außerhalb und ist erst gebaut, wenn der Host geklärt ist.
- **Konformität durch Provenienz.** Der JWE-Klartext ist das echte, labor-attestierte Bündel (U2-ADR-045) — der Share trägt den echten `performer`, nicht Selbst-Auskunft.
- **Zero-Knowledge-Host.** `U`-Flag + Schlüssel-im-Link ⇒ der Ablage-Host ist untrusted; er sieht nie Klartext. Das erlaubt später einen dummen Statik-Host statt eines Vivodepot-Servers.
- **Gleiche Primitive.** A256GCM ist AES-256-GCM — dieselbe Grundlage, die Vivodepot schon nutzt. Die JWE-Compact-Serialisierung ist von Hand gerollt (keine jose-Lib inline) — deshalb der Round-Trip-Test **und** die Empfehlung einer eigenen Krypto-Review.

## Konsequenzen

- **Offen (blockiert den Share):** WER hostet die verschlüsselte Datei? — technischer xShare-Kontakt. Bis dahin kein durchlaufender Share; der Offline-Teil ist fertig.
- **Nicht im Scope:** Consumer/Empfangs-Seite (SHL auflösen), UI-Verdrahtung, QR-Rendering des `shlink:/` (QR-Infra existiert bereits).
- **Krypto-Review empfohlen** (separat): hand-gerollte JWE-Serialisierung, IV-Einmaligkeit, Tag-Behandlung, AAD-Bindung.

## Verifikation

- `tests/shl-provider.test.js` (6 Tests): JWE-Round-Trip entschlüsselt **byte-verbatim** zum importierten Original (Kern-Beweis, ursprünglich gegen das IG-Beispiel Bundle-SimpleChemistryResultReport.json geprüft — als Fixture ins Repo kopiert, am 12.09.2026 durch ein selbst erzeugtes Profil-Bündel ersetzt, da byte-verbatim/profil-agnostisch keinen echten Inhalt braucht; s. `tests/fixtures/README.md`); `alg:dir`/`enc:A256GCM`/`cty` im Header, `encrypted_key` leer; `key` 43 Zeichen base64url; **frischer Schlüssel je Aufruf**; `shlink:/`-URI decodiert zu `{url,key,flag:U,label,exp}` + url-Grenze 128; Upload-Stub wirft TODO (voller Weg blockiert dort); nicht-autoritative Einträge werfen.
- Node-Suite **1111/0/1**. WCAG **33/0**. **Block-Pin `8d31c678…` unverändert**, JWS-Block read-only genutzt. `vivodepot.html.sha256` nachgezogen. Kein Push.

## Nachtrag (2026-07-12) — SHL-„Sicher weitergeben"-Affordance (Commit `7336cc5`, gepusht)

Der in diesem ADR offen gelassene Bürger-Weg ist als **Affordance** gebaut: am **autoritativen
Mappe-Eintrag** (importiertes Original, Klasse-4) erscheint **„Sicher weitergeben"** → `flowShlVorbereiten`
erzeugt **EINMAL** die JWE **lokal** und baut nach **manueller HTTPS-URL-Eingabe** den `shlink:/`.

- **Experimentell + manueller Host.** Das Hochladen der JWE ist **extern** (SFTP auf **IONOS**,
  von Hand); die URL wird danach von Hand eingegeben. Der Host ist ein **Testaufbau, keine Architektur** —
  der Ablage-Weg ist als eigene ADR-Schuld benannt (dated ADR + Ablauf-Trigger).
- **Offline-Invariante gewahrt.** Die App lädt **nicht selbst** hoch: `connect-src 'none'`;
  `shlDateiHochladen` bleibt **bewusst Stub**. Der `shlink:/` entsteht rein lokal aus der lokal erzeugten
  JWE — **kein Netzaufruf der App**.
- **Auflagen:** URL **≤128 Zeichen** (`shlUriBauen` wirft sonst), unrätbar, zeitbegrenzt (`exp` 7 Tage;
  statisches Hosting = kein Auto-Löschen → Datei nach Test von Hand entfernen). „One-Time" ist damit
  best-effort.
- **Ende-zu-Ende belegt (12.07.):** am Gerät „Sicher weitergeben" erzeugt; JWE auf IONOS (GET 200,
  intakter JWE `dir`/`A256GCM`); **Receiver-Simulation** (Standard-RFC-7516, unabhängig): shlink decodiert
  → JWE geholt → AES-256-GCM entschlüsselt (GCM-Auth grün) → Klartext = eu-lab-Bündel „Laboratory Report
  of Villa Marta", 135 mg/dl. Browser-verifiziert (lokale Preview): Modal, `shlink:/{url,key(43),flag:U,
  label,exp}`, >128 → Fehler.
- **SHL-Krypto** wartet weiter auf **externen Review** (hand-gerollte JWE, s. oben). SW-Cache v50 zur Bauzeit.

## Korrektur (26.09.2026) — drei Sätze oben stimmen nicht mehr

Der Text oben bleibt stehen, wie er am 04.07. und 12.07. galt. Drei seiner Aussagen sind seitdem
überholt; sie werden hier korrigiert, nicht ersetzt.

1. **„`flag:'U'`" ist nicht mehr der einzige Weg.** Der Provider kennt zwei Freigabewege,
   `SHL_FREIGABEWEGE` in `vivodepot.html`: `direkt` (Flag `U`, Direkt-GET, Voreinstellung) und
   `manifest` (kein Flag; der Empfänger fordert per `POST` ein Manifest an, der Regelweg der
   Spezifikation). Anlass: ein Empfänger in der Gazelle-Validierung (TI-727) konnte ausschließlich
   den Manifest-Weg. **Die Falle dabei:** das frühere `teile.flag || 'U'` hätte den Manifest-Weg
   still zum Direkt-Weg gemacht, denn sein Flag ist der leere String. „Kein Flag" gehört nicht als
   `flag: ""` in den Payload, sondern gar nicht hinein. Beleg: `tests/shl-provider.test.js`, sechs
   Proben zu den Wegen, darunter die Regression.
2. **„Der Ablage-/Upload-Schritt bleibt bewusst offen" / „WER hostet?"** — geschlossen durch
   U2-ADR-183 (`share.vivodepot.de`, seit 29.08.2026 live). Hochgeladen wird dort, von der Bürgerin,
   über eine eigene Seite. `shlDateiHochladen` bleibt ein Stub, aber nicht mehr als offene Stelle,
   sondern als **Riegel**: der Kern lädt nie selbst hoch (`connect-src 'none'`), und wer die
   Funktion ruft, bekommt einen Fehler, keinen Netzaufruf.
3. **„Nicht im Scope: Consumer/Empfangs-Seite"** — die Empfangs-Seite gibt es. Die Abhol-Seite
   (`share/empfangen.html`, `.js`, `.css`) liegt seit 26.09.2026 versioniert in diesem Repo und löst
   einen fremden `shlink:/` auf, für beide Wege (Nachtrag in U2-ADR-183). Die Einlese-Tür des Kerns
   verweist auf sie (`flowEinlesenZentral`).

## Nachtrag (09.10.2026) — die Ablage-Adresse im Teil-Link wird geprüft, der Host vor dem Link bestätigt

Der Text oben bleibt stehen. Er beschreibt für die Adresse der Ablage nur die Länge (`url` ≤ 128 Zeichen). Das reichte nicht.

**Anlass.** Befund SHL-ABLAGE-URL-UNGEPRUEFT (07.10.2026, MITTEL). `shlUriBauen` prüfte die Adresse der Ablage nur auf ihre Länge, die Abholseite (`share/empfangen.js`) die Adresse aus dem Link und die `location` aus dem Manifest nur auf den Anfang `https://`. Durch gingen Adressen mit anderem Anfang (`http:`, `javascript:`, `data:`), mit Zugangsdaten (`https://name:pw@host`) und mit Leer- und Steuerzeichen. Die Person sah den Host nicht, bevor der Link entstand. Der Inhalt der Datei blieb dabei verschlüsselt; der Link kann aber auf eine Adresse zeigen, die die Person nicht meinte. Der Mangel gilt für alle Fassungen mit dem Freigabe-Link (Stand vor dem Fix: `git show 0e6607309:vivodepot.html`, `shlUriBauen`, nur Längenprüfung).

**Entscheidung.**

1. **Ein Block entscheidet, an beiden Stellen.** `shlAblageUrlPruefen` (Kommentarrahmen `SHL-ABLAGE-URL-BLOCK … ENDE SHL-ABLAGE-URL-BLOCK`) steht zeichengleich in `vivodepot.html` und in `share/empfangen.js`. Er lässt eine Adresse nur durch, wenn sie
   - mit `new URL()` als `https:` gelesen wird,
   - keine Zugangsdaten trägt,
   - keinen Host-Teil auslässt,
   - kein Leer-, Steuer- oder Unicode-Leerzeichen enthält, auch nicht prozentkodiert (`%00`–`%1f`, `%20`, `%7f`),
   - keinen Backslash enthält (prozentkodiert als `%5c` wird er nicht geprüft),
   - und der Parser nichts still entfernt oder umdeutet: die gelesene Adresse muss der Originaleingabe entsprechen.
   Jede abgewiesene Adresse bekommt einen Grund (`leer`, `laenge`, `zeichen`, `form`, `kein-https`, `zugangsdaten`).
2. **Die 128 Zeichen gelten für die `url` im Link, beim Erzeugen und beim Lesen.** Das ist die Grenze der Spezifikation für die `url` im `shlink:/` (siehe oben). Nur die `location` im Manifest hat keine solche Grenze und wird mit `{ ohneLaenge: true }` geprüft.
3. **Erzeugen.** `shlUriBauen` wirft bei jeder abgewiesenen Adresse; der Dialog zeigt den neu gefassten Text `shlUrlFehler`.
4. **Der Host steht vor dem Link da.** Vor dem Bauen zeigt der Dialog „Die Datei liegt bei: {host}. Ist das die Ablage, auf die Sie die Datei hochgeladen haben?“ (`shlHostBestaetigen`). Erst nach „Ja, Freigabe-Link erzeugen“ (`shlHostKnopf`) entsteht der Link. Weicht der Host von der Ablage in `MARKEN_ADRESSEN.shlAblage` ab (U2-ADR-183: `share.vivodepot.de`), steht ein Hinweis dabei (`shlHostFremd`: „Das ist nicht die voreingestellte Ablage. Erzeugen Sie den Link nur, wenn Sie die Datei selbst dort abgelegt haben.“). Der Hinweis nennt keine Marke, damit ein Partnerprodukt ihn ohne Vivodepot zeigt. Die Anzeige setzt den Host mit `textContent`, nicht mit `innerHTML`.
5. **Abholseite.** `share/empfangen.js` prüft die `url` des Links und die `location` des Manifests über denselben Block. Die frühere Prüfung nur auf den Anfang `https://` entfällt.

**Was dieser Nachtrag nicht ändert.** Er sagt nichts darüber, welcher Host gut ist. Eine Person darf eine andere Ablage als `share.vivodepot.de` verwenden; sie sieht dann den Host und den Hinweis. Offline-Invariante (`connect-src 'none'`), JWE-Form und Schlüssel im Link bleiben wie oben. U2-ADR-183 bleibt unberührt (es sagt nichts zum Adress-Schema).

**Vorbeugung.** Die Befund-Ratsche führt den Befund als geschlossen; ausgeliefert ist der Fix ab v923. Als Abnahme der Vorbeugung ist eine Klassenprobe benannt: Jede Stelle in Kern und Abholseite, die eine Adresse aus einem Link oder Manifest übernimmt und aufruft, geht durch den Block oder steht mit Grund in einer Liste, die nur sinken darf. Diese Klassenprobe ist offen und noch nicht gebaut; die Belege unten decken Kern und Abholseite einzeln.

## Nachtrag (02.11.2026) — „Link senden“ für Auszüge, auch für die Patient Summary

Der Text oben bleibt stehen. Er beschreibt den Freigabe-Link für ein importiertes Original („Sicher weitergeben“). Seit L1b geht
derselbe Link auch für Auszüge, die die Person selbst zusammenstellt; das stand bisher in keiner ADR.

**Entscheidung.**

1. **Ein Weg für alle Auszüge.** `auszugLinkTeile(blob, { mime })` packt die Datei eines Auszugs in den JWE dieses Dokuments
   (dir/A256GCM, Schlüssel im Link): ein FHIR-Dokument mit seinen Bytes, jede andere Datei als FHIR Binary mit `contentType` aus der
   Liste `AUSZUG_INHALTSTYPEN`. `flowLinkSenden` zeigt danach denselben Dialog wie „Sicher weitergeben“. Der Schalter
   `LINK_SENDEN_FUER_AUSZUEGE` steht nur mit einem grünen Validator-Beleg auf `true` (`tools/link-senden-validator-beleg.json`).
2. **Die Patient Summary gehört dazu.** `flowGesundheitFhirExport` baut das IPS-Dokument einmal (`fhirIpsBundle`, Composition-Typ
   LOINC 60591-5) aus genau den Feldern, die die Person in der Übersicht gewählt hat. Nach „Herausgeben“ wählt sie Datei oder Link;
   beide tragen dieselben Bytes. Die Verdrahtung ist dieselbe wie beim Anlass-Auszug (`flowAnlassExport`), die Vereinbarung kommt
   vor der Wahl.
3. **Die Aufrufer sind gezählt.** `auszugLinkTeile` rufen nur die Antwort an eine Stelle (`antwortLinkTeile`), der Anlass-Auszug
   (`flowAnlassExport`) und die Patient Summary (`flowGesundheitFhirExport`). Ein weiterer Aufrufer wird bewusst
   freigegeben, der Zähler steht in `tests/link-senden-auszug.test.js`.
4. **Im Sub-Depot gilt dieselbe Regel wie beim Herunterladen.** Der Link entsteht aus demselben Blob; für den Link gibt es keine
   eigene Freigabe.

**Was dieser Nachtrag nicht ändert.** Offline-Invariante (`connect-src 'none'`), JWE-Form, Ablage und Abholseite (U2-ADR-183) bleiben
wie oben. Ob ein Link nur einmal abrufbar ist, entscheidet die Ablage, nicht dieser Weg (Nachtrag unten, „Einmal abrufbar nur über die Ablage“).
Der IPS-Ausbau (weitere Abschnitte) ist nicht Teil dieses Nachtrags.

**Offen.** Den Validator-Beleg für den neuen Fall `ips-auszug-direkt` erzeugt `tools/link-senden-validator-beleg.js` erst auf einer
Maschine mit Java und Netz; bis dahin gilt der Beleg für die übrigen Fälle.

## Nachtrag (02.11.2026) — „Einmal abrufbar“ nur über die Ablage

Der Text oben bleibt stehen. Er sagt, dass eine Person eine andere Ablage als die voreingestellte verwenden darf. Was der Link
dann zusagt, stand nirgends: Der Dialog zeigte das One-Time-Share-Zeichen vor jeder Adresswahl, und die Hilfe nannte den Link ohne
Bedingung „einmal abrufbar“ (Befund SHL-EINMALIG-OHNE-TRAEGER).

**Grundlage.** Einmal abrufbar ist ein Link nur, wenn die Ablage die Datei nach dem ersten Abruf verbraucht. Der Kern kann das
nicht erzwingen: Wer Datei und Link hat, entschlüsselt beliebig oft, und die SMART-Health-Links-Spezifikation kennt Einmaligkeit
nur als Eigenschaft des Servers. Die voreingestellte Ablage verbraucht die Datei beim ersten Abruf (U2-ADR-183). Im Pod gibt es
keinen einmaligen Abruf (U2-ADR-512 Nr. 9). Bei einer anderen Adresse weiß die Anwendung es nicht.

**Entscheidung.**

1. **Erkennung.** `shlEinmaligZusage(url)` sagt `ja` nur, wenn die Adresse durch `shlAblageUrlPruefen` geht, ihr Host gleich dem
   Host von `MARKEN_ADRESSEN.shlAblage` ist und Pfad und Abfrage genau eine der zwei Formen der Ablage haben:
   `holen.php?t=` mit 48 Kleinbuchstaben-Hexziffern oder `manifest.php?m=` mit 64. Jede andere Adresse ergibt `nein`, auch ein
   Doppelgänger des Hosts, ein anderer Port, ein Fragment oder ein weiterer Parameter.
2. **Anzeige am Link.** Das Ergebnis zeigt über dem Link „Einmal abrufbar · gültig bis {datum}“ (`shlZusageEinmalig`) oder
   „Nicht einmalig · Ablauf im Link {datum}“ (`shlZusageNichtEinmalig`). Bei einer anderen Ablage trägt die Frist nur der Link
   (`exp` ist in der SHL-Spezifikation ein Hinweis, ein Pod löscht nichts von selbst); darum dort keine Zusage „gültig bis“.
3. **Zeichen.** Das One-Time-Share-Zeichen steht verborgen im Dialog und wird erst sichtbar, wenn der gebaute Link `ja` ergibt.
4. **Hilfe.** Die Hilfe nennt den Link „über die voreingestellte Ablage“ einmal abrufbar und sagt, dass bei einer anderen Ablage
   „Nicht einmalig“ am Link steht. Die sieben Tage nennt sie als Ablauf im Link; die voreingestellte Ablage löscht die Datei beim Abruf, sonst nach Ablauf
   (täglicher Aufräumlauf, U2-ADR-183).
5. **Vermerk.** Die Nachfrage für „Herausgegeben“ belegt den Umfang mit Host und Zusage vor („Link über {host} · …“).

**Was dieser Nachtrag nicht ändert.** Schlüssel, JWE, Payload des Links (`_shlTeile`, `_jweCompactDir`, `shlUriBauen`) und der
SHL-ABLAGE-URL-BLOCK bleiben gleich, ebenso `connect-src 'none'`. Fremde Ablagen bleiben erlaubt. Ob die Ablage den Code von
U2-ADR-183 wirklich fährt, kann der Kern nicht nachsehen. Ein Partnerprodukt mit eigener `MARKEN_ADRESSEN.shlAblage` bekommt `ja`
nur für die zwei Formen dieser Ablage; ob sein Host verbraucht, ist dort nachzuweisen.

## Nachtrag (23.12.2026) — Schlüssel und Verschlüsselung stehen in `crypto/health-link.js`, die Angaben im Modul

Der Kern trägt weder das Format des Links noch dessen Texte und Namen. Die Regeln, wer was teilen darf, bleiben im Kern.

- **`crypto/health-link.js`** (Quelldatei nach U2-ADR-146, mit Prüfsumme): Schlüssel, JWE, Aufbau des Links, die zweite Datei, der Link aus der Rückgabe
  einer Ablage. **`crypto/health-link-open.js`**: Lesen des Links und Entschlüsseln; das Studio sendet nur und trägt diese Datei nicht. Nur in diesen
  beiden liegt der Schlüssel im Klartext. Die Bytes sind dieselben wie bisher.
- **Ablauf:** Wie lange ein Link ohne eigene Angabe gilt, nennt das Modul `product-intervals` (`linkValidDays`, weiter 7 Tage), im Kern und im Studio.
  Ein Rezept kann die Zeit kürzen, nicht verlängern. Ohne die Angabe entsteht kein Link.
- **`transfers/link-address.js`**: die Adressprüfung (früher SHL-ABLAGE-URL-BLOCK), „einmal abrufbar“ und das Lesen des Rückgabe-Texts. Kern, Studio
  und Abholseite tragen dieselbe Datei.
- **Modul** `format-angaben`, Zeile `link-share`: Fenstername, Namen der Nachrichten an die Abholseite, Fehlertexte, Dialogtexte, Dateiname.
- **Im Kern** bleiben: nur Originale, nur Gesundheit, die Größengrenze, die Prüfung von Fenster und Herkunft jeder Nachricht, die Frist, und
  `linkUploadBlocked`: der Kern lädt nie selbst hoch.
- **Fehlt eine Angabe**, sendet und empfängt der Kern nichts. Ein anderes Modul wirkt ohne Änderung am Kern.

Frühere Namen in diesem Dokument und in U2-ADR-183: `_shlTeile` ist `health-link.parts`, `shlUriBauen` ist `health-link.build`, `shlLinkLesen` ist
`health-link.read`, `shlAblageUrlPruefen` ist `check` und `shlEinmaligZusage` ist `oneTime` in `transfers/link-address.js`, `shlHolen` ist `linkPickup`,
`shlEmpfangen` ist `linkReceive`, `flowShlVorbereiten` ist `flowDocumentLink`, `flowShlEmpfangen` ist `flowLinkReceive`.

## Konformität

```konformitaet
aussage:   Der JWE-Round-Trip (dir/A256GCM) entschlüsselt byte-verbatim zum importierten
           autoritativen Original — kein Neubau des Klartexts, echte Provenienz.
zustand:   prüfbar
pruefung:  tests/shl-provider.test.js#[U2-ADR-047] JWE round-trip: dir/A256GCM entschlüsselt VERBATIM zum importierten Original
quelle:    invariante
```

*Bindung nachgetragen 05.08.2026 (ADR-Konformitäts-Wächter, Tranche 1).*

```konformitaet
aussage:   Der Manifest-Weg trägt KEIN Flag im Payload; ein leerer Flag-Wert wird nicht still zum
           Direkt-Weg (U).
zustand:   prüfbar
pruefung:  tests/shl-provider.test.js#[U2-ADR-047] REGRESSION: der leere Flag-Wert darf nicht still zu U werden
quelle:    invariante
```

*Zweite Bindung nachgetragen 26.09.2026 (Korrektur oben, Punkt 1).*

*Bindungen nachgetragen 10.10.2026 (Nachtrag 09.10.2026, Befund SHL-ABLAGE-URL-UNGEPRUEFT).*

```konformitaet
aussage:   Kern, Studio und Abholseite prüfen die Ablage-Adresse mit derselben Quelldatei
           (transfers/link-address.js), und alle entscheiden bei jeder Adresse gleich.
zustand:   geprüft
herkunft:  U2-ADR-047-Nachtrag (09.10.2026), Befund SHL-ABLAGE-URL-UNGEPRUEFT; eine Quelldatei seit 23.12.2026 (U2-ADR-146)
pruefung:  tests/shl-ablage-url-pruefen.test.js#[SHL-Adresse·Quelle] Kern, Studio und Abholseite tragen dieselbe Datei transfers/link-address.js, und alle entscheiden gleich
```

```konformitaet
aussage:   Gute Adressen gehen mit Host durch; jede böse Form (anderes Schema, Zugangsdaten, Leer- und
           Steuerzeichen) fällt mit ihrem Grund und ging durch die frühere Prüfung (nur Länge bzw. Anfang).
zustand:   geprüft
herkunft:  U2-ADR-047-Nachtrag (09.10.2026), Befund SHL-ABLAGE-URL-UNGEPRUEFT
pruefung:  tests/shl-ablage-url-pruefen.test.js#[SHL-Adresse] gute Adressen gehen durch, mit Host; jede böse Form fällt mit ihrem Grund
pruefung:  tests/shl-ablage-url-pruefen.test.js#[SHL-Adresse·Rot] jede böse Form ging durch die alte Prüfung — Erzeugen: nur Länge, Lesen: nur Präfix
```

```konformitaet
aussage:   shlUriBauen wirft bei jeder bösen Form, und die Abholseite prüft Link-Adresse und Manifest-location
           über den Block, nicht mehr über eine Präfix-Regel.
zustand:   geprüft
herkunft:  U2-ADR-047-Nachtrag (09.10.2026)
pruefung:  tests/shl-ablage-url-pruefen.test.js#[SHL-Adresse·Erzeugen] shlUriBauen wirft bei jeder bösen Form und baut den Link bei einer guten
pruefung:  tests/shl-ablage-url-pruefen.test.js#[SHL-Adresse·Lesen] die Abholseite prüft url und location über den Block, keine Präfix-Regex mehr
```

```konformitaet
aussage:   Der Host steht sichtbar da, bevor der Link entsteht; ein anderer Host als die voreingestellte Ablage
           bekommt einen Hinweis.
zustand:   geprüft
herkunft:  U2-ADR-047-Nachtrag (09.10.2026)
pruefung:  tests/shl-ablage-url-pruefen.test.js#[SHL-Adresse·Oberfläche] der Host steht sichtbar da, bevor der Link entsteht; ein fremder Host bekommt einen Hinweis
```

*Bindung nachgetragen 02.11.2026 (Nachtrag 02.11.2026, Patient Summary per Link).*

```konformitaet
aussage:   Die Patient Summary geht wahlweise als Datei oder als Link hinaus; der Link trägt dasselbe IPS-Dokument
           (document, Composition 60591-5) mit genau den gewählten Feldern.
zustand:   geprüft
herkunft:  U2-ADR-047-Nachtrag (02.11.2026)
pruefung:  tests/link-senden-patient-summary.test.js#[Link senden·Patient Summary·Gegenrichtung] nur das andere Feld gewählt: nur dieses steht im Link
pruefung:  tests/link-senden-patient-summary.test.js#[Link senden·Patient Summary·Wege] dieselbe Verdrahtung wie der Anlass-Auszug: ein Blob, zwei Türen; programmatischer Aufruf nur Datei; Sub-Depot wie der Download
pruefung:  tests/link-senden-auszug.test.js#[Link senden·Auszug] der Schalter steht seit L1b an; auszugLinkTeile rufen nur die Antwort, der Anlass-Auszug, die Patient Summary und die Demo-Station
```

*Bindung nachgetragen 02.11.2026 (Nachtrag 02.11.2026, „Einmal abrufbar“ nur über die Ablage).*

```konformitaet
aussage:   „Einmal abrufbar“ sagt die Anwendung nur für einen Link auf die voreingestellte Ablage (holen.php?t=… oder
           manifest.php?m=…); jeder andere Link, auch aus dem Pod, trägt sichtbar „Nicht einmalig“. Jede Einmaligkeits-Formel
           in Kern und Textsätzen steht mit ihrer Bedingung in einer Liste, die nur kürzer werden darf.
zustand:   geprüft
herkunft:  U2-ADR-047-Nachtrag (02.11.2026, „Einmal abrufbar“ nur über die Ablage)
pruefung:  tests/shl-einmaligkeit-zusage.test.js#[Einmalig·Erkennung] „ja“ nur für holen.php?t=<48 hex> und manifest.php?m=<64 hex> der voreingestellten Ablage, jede andere Form „nein“
pruefung:  tests/shl-einmaligkeit-zusage.test.js#[Einmalig·Oberfläche] das Ergebnis sagt sichtbar „Einmal abrufbar“ oder „Nicht einmalig“, mit dem Datum; Pod und fremde Ablage „nicht einmalig“
pruefung:  tests/shl-einmaligkeit-zusage.test.js#[Einmalig·Klasse·Wächter] jede Einmaligkeits-Formel in Kern und Textsätzen steht mit ihrer Bedingung in ZUSAGEN_EINMALIG, jeder Eintrag hat eine Fundstelle
```

```konformitaet
aussage:   Namen, Nachrichten und Texte des Links kommen aus dem Modul; ohne sie sendet und empfängt der Kern nichts,
           und die Regeln im Kern gelten weiter.
zustand:   geprüft
herkunft:  U2-ADR-047-Nachtrag (23.12.2026)
pruefung:  tests/link-share-from-module.test.js#[Link·Module·Red proof] without the row nothing is posted, also not for a message without a type
quelle:    invariante
```
