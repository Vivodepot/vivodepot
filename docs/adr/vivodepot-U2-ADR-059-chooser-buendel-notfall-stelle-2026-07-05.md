# U2-ADR-059 — Chooser-Bündel: Fachpfad-Schnitt · Notfall-Stelle · Karte/QR raus aus „Ganzes Depot"

**Datum:** 05.07.2026
**Status:** **Angenommen** (02.08.2026 offiziell angenommen) · vorher Entwurf · gebaut 05.07.2026 (Suite/E2E/Gates grün; Annahme = Produktentscheidung).
**Status heute:** gilt — Beleg in `vivodepot.html`: `fachpfad:true` an `vivodepot-beta`/`provider-credential` mit Filter in `flowEinlesen` (Z. 13631/13654/15198), `geheZuNotfall()` + Sidebar-Eintrag `data-notfall` (Z. 20408, 23859, 23913), „Ganzes Depot" ruft `flowVollDepotPdf()` direkt; alle drei Testdateien (`fachpfad-schnitt.test.js`, `notfall-stelle.test.js`, `herausgeben-zentral-neutral.test.js`) weiter vorhanden.
**Nummer:** U2-ADR-059 (verifiziert: höchste belegte in `docs/adr/` ist U2-ADR-058).
**Typ:** Wege-/Render-Struktur (kein Krypto, keine Datenmodell-Änderung).
**Bezug:** UX-Spez Teil 4a §4/§6 (Chooser-Konsistenz, Fachpfade) · U2-ADR-055 (Knopf-Flut→Chooser) · U2-ADR-056/057 (neutrale Türen) · U2-ADR-058 (Ganzes Depot) · ADR-099 (gemeinsame Akut-Allowlist).

---

## Kontext

Drei zusammenhängende Delta aus dem Chooser-/Türen-Aufräumen, in einem Durchgang:

1. **Fachpfad-Delta (4a §6):** der Bereich-Einlese-Chooser zeigte in JEDEM Bereich `provider-credential` und `vivodepot-beta`. Read-only-Befund: beide sind `kategorie:'depot'`, content-geroutet, ohne sektorId-Bezug (`flowImportDatei(formatId)` bekommt keinen Bereich; die signierte Nutzlast bzw. der Inhalt routet, nicht die Tür). Es gibt **keinen** Bürger-Pfad, auf dem sie bereich-spezifisch gebraucht werden — immer Fachtür.
2. **Notfall-Delta:** Notfallkarte + QR saßen in „Ganzes Depot" (U2-ADR-058). Read-only-Befund: Karte, QR **und** die (bislang nur per Sanitäter-aus-Datei erreichbare) Notfall-Sicht `renderNotfall` teilen sich EINE Quelle — `notfallKernModell`/`NOTFALL_KERN_FELDER` (ADR-099). Ein eingeloggter **Bürger** hatte aber **keinen** Einstieg in die Live-Sicht.
3. **„Ganzes Depot"-Delta:** nach dem Wegzug von Karte/QR bleibt whole-depot-herausgeben = nur Gesamt-PDF.

## Entscheidung

**(1) Fachpfad-Schnitt.** `provider-credential` + `vivodepot-beta` tragen `fachpfad:true`; `flowEinlesen` filtert `importFormateFuerSektor(sektorId).filter(f => !f.fachpfad)`. Der Bereich-Chooser zeigt nur noch die bereichseigenen Formate + `json`. Die Fachpfade bleiben als Formate bestehen und über die zentrale „Ganzes Depot — Datei automatisch erkennen" (`flowImportAuto`/`importFormatErkennen`) erreichbar — verlustfrei. `renderSektor`-Guard (Z. `.some(kategorie==='sektor')`) unberührt.

**(2) Notfall-Stelle (Bürger-Tür).** Neuer Sidebar-Eintrag **„Notfall"** (`data-notfall`) → `geheZuNotfall()`: nullt `notfallStufe1` explizit und setzt den Notfall-Modus → `renderNotfall` baut LIVE aus `notfallKernModell`. `renderNotfall` bekommt im Bürger-Kontext (`!notfallStufe1`) **[Notfallkarte drucken] + [QR anzeigen]** (beide aus derselben Quelle; QR nur bei inline-qrcode-Lib). **Getrennt** vom passwortlosen Sanitäter-aus-Datei-Weg (`flowNotfallAusDatei` auf Welcome/Overlay, setzt `notfallStufe1`): verschiedene Kontexte (Sidebar vs. Vor-Login-Overlay), verschiedene Datenquellen (live vs. Datei-Cache); im Sanitäter-Kontext hängen Karte/QR NICHT (sie läsen das leere `data`). Geteilt wird NUR `notfallKernModell`.

**(3) „Ganzes Depot" → direkt Gesamt-PDF.** Karte/QR raus aus `flowHerausgebenGanzesDepot`; da nur noch ein Format bleibt, ist der Sub-Chooser aufgelöst — „Ganzes Depot" ruft direkt `flowVollDepotPdf()` (ein Klick weniger, kein leerer Ein-Knopf-Chooser). Funktion `flowHerausgebenGanzesDepot` entfernt.

## Begründung

- **Zielgruppen-Chooser bleibt sauber (4a §6):** Fachpfade sind kein Bürger-Standardweg; sie verschwinden aus dem Bereich-Chooser, ohne Fähigkeit zu verlieren (Auto-Erkennung deckt sie).
- **Notfall an einem Ort, Trennung gewahrt:** Sicht/Karte/QR aus einer Quelle, eine Bürger-Tür — aber der passwortlose Sanitäter-Weg bleibt ein anderer Kontext; `notfallStufe1` als einziger geteilter Zustand wird bei Depot-Reset + Rückweg + im Bürger-Handler genullt → nie Verwechslung.
- **Ehrliche Tür:** „Ganzes Depot" hat genau eine Herausgabe-Form (Gesamt-PDF) → direkt, kein Alibi-Chooser.

## Umsetzung

- `vivodepot.html`: `fachpfad:true` an provider-credential/vivodepot-beta; `flowEinlesen`-Filter; neue `geheZuNotfall()`; Sidebar-Eintrag `data-notfall` + Verdrahtung; `renderNotfall` Karte/QR-Aktionen (gated `!notfallStufe1`); `flowHerausgebenZentral` „Ganzes Depot" → `flowVollDepotPdf()` direkt; `flowHerausgebenGanzesDepot` + `herausgebenGanzesDepotHinweis` entfernt; STRINGS `navNotfall`.
- `tests/load-kern.js`: `geheZuNotfall` im Verify-Hook.
- Tests: `fachpfad-schnitt.test.js` (neu, 3), `notfall-stelle.test.js` (neu, 6 — Bürger-Live-Sicht, Karte/QR-Gate, Trennung Bürger/Sanitäter), `herausgeben-zentral-neutral.test.js` (Test 6/7 auf Direkt-PDF + „kein Karte/QR im Herausgeben-Weg" nachgezogen).
- `sw.js` + `pages/sw.js`: Cache v7 → **v8**. `vivodepot.html.sha256` nachgezogen.
- Browser-Preview verifiziert: Sidebar-Notfall, Live-Sicht (Blutgruppe/Allergie) + Karte/QR, Fachpfad-freier Einlese-Chooser.

## Konsequenzen

- **Positiv:** Bereich-Chooser zielgruppen-sauber; Notfall gebündelt + Bürger-erreichbar bei gewahrter Sanitäter-Trennung; „Ganzes Depot" ehrlich.
- **Offen (Produktentscheidung):** ob die Sidebar-Position „Notfall" (Top-Cluster nach „Für einen Anlass") bleibt.
- **Neutral:** Node-Suite 1174/1174 (+8), E2E 16/16, Krypto-Harness 24/0, Block-Pin `8d31c678…` + JWS-Pin `d0541ea7…` unverändert. Kein Push (eine Produktentscheidung).

## Nachtrag 23.12.2026 — Modus, Texte und Gruppen der Notfall-Sicht kommen aus dem Modul `quick-view`

**Anlass.** Entscheidung vom 19.12.2026: Der Kern trägt keine Inhalte. Für die Person ändert sich nichts.

1. **Was umzieht.** Das Inhalts-Modul `quick-view` nennt den Modus und seine Farbe, die Texte, die Gruppen und ihre Reihenfolge, den Ort, an dem
   „Angaben ändern“ beginnt, und die Rolle der Listen für die Betriebs-Seite. Kern und Lese-App lesen dasselbe Modul.
2. **Regeln, die im Kern bleiben.** Die Sicht ist nur zum Lesen. Aus jeder anderen Ansicht heraus wird sie auf einem Weg verlassen
   (`leaveQuickViewIfOpen`, vorher an jeder Stelle einzeln). Er wechselt nur den Modus und öffnet nie ein Depot. Kein Modul kann den Anker oder die Vollmacht ersetzen.
3. **Fehlt eine Angabe,** wird nicht gebaut. Fehlt das Modul zur Laufzeit, öffnet und schließt die Sicht weiter, zeigt jede Angabe der Karte und sagt, dass
   sie unvollständig ist. Eine Angabe, die keine Gruppe aufnimmt, steht am Ende, statt zu fehlen.
4. **Stilklassen.** Die Klassen und Merkmale der Sicht heißen `quick-…`, `data-quick…` und `modus-quick`, in Kern, Lese-App, Grundstil und Schutz-Stil
   zugleich; die Regeln selbst sind gleich. Das Muster der geschützten Selektoren (`geschuetztMuster`) nennt den neuen und den alten Namen: Ein
   Erscheinungsbild kann die Notfall-Sicht weiter weder umgestalten noch verbergen.

## Nachtrag 24.12.2026 — Der Kern findet vier Import-Formate an ihrer Rolle, nicht an ihrer Kennung

**Anlass.** Entscheidung vom 19.12.2026: Der Kern trägt keine Inhalte. Für die Person ändert sich nichts.

1. **Rolle.** Ein Format-Modul nennt in seinem Import die `role`: `whole-depot` (das ganze Depot), `earlier-app` (die Datei der früheren App),
   `template-certificate` (das Zertifikat einer Vorlage, U2-ADR-404) oder `agreement-condition` (die Bedingung einer Vereinbarung, die mit einem Auszug reist). Der Knopf „alte App“, sein Text, die Art der Meldung und der Einlass der
   Vorlagen-Zertifikate folgen der Rolle. Das Merkmal einer Datei mit mehreren Profilen nennt das Modul ebenfalls (`bundle`).
2. **Fehlt die Rolle oder nennen sie zwei Module,** gibt es diesen Weg nicht, und der Kern rät nicht. Ein Rezept, dessen Modul die Arbeit einer Rolle
   tut, ohne sie zu nennen, wird nicht gebaut. Ein Format aus einem Depot hat keine Rolle.
   Ohne das Format der Bedingung geht ein Auszug mit Vereinbarung nicht hinaus, statt ohne seine Bedingung.

```yaml
konformitaet:
  - aussage: >-
      Modus, Texte und Gruppen der Notfall-Sicht stehen im Modul quick-view; fehlt eine Angabe, bricht der Bau ab.
    zustand: erfuellt
    herkunft: U2-ADR-059, Nachtrag 23.12.2026 Nr. 1, 3
    pruefung:
      - tests/quick-view-module.test.js "[quick-view] core and reader name no mode, no group and no text of the view"
      - tests/quick-view-module.test.js "[quick-view·Build] every gap, a second module and a mode of the core stop the build"
  - aussage: >-
      Die Notfall-Sicht ist nur zum Lesen, und jede andere Ansicht verlässt sie auf demselben Weg, der nie ein Depot öffnet.
    zustand: erfuellt
    herkunft: U2-ADR-059, Nachtrag 23.12.2026 Nr. 2
    pruefung:
      - tests/quick-view-module.test.js "[quick-view·Way out] read only; every other view leaves it by the one way, and leaving opens no depot"
      - tests/quick-view-module.test.js "[quick-view·Way out] a locked application stays locked: leaving brings back no data"
  - aussage: >-
      Keine Angabe der Karte geht in der Notfall-Sicht verloren, auch wenn das Modul fehlt oder sie keiner Gruppe zuordnet.
    zustand: erfuellt
    herkunft: U2-ADR-059, Nachtrag 23.12.2026 Nr. 3
    pruefung:
      - tests/quick-view-module.test.js "[quick-view·Strict] without the module it opens, shows every row, says that it is incomplete and closes"
      - tests/quick-view-module.test.js "[quick-view·Second module] an invented module changes groups and order without a change of the core, and no row gets lost"
  - aussage: >-
      Ein Erscheinungsbild kann keine Regel an die Notfall-Sicht setzen, weder unter dem neuen noch unter dem alten Klassennamen.
    zustand: erfuellt
    herkunft: U2-ADR-059, Nachtrag 23.12.2026 Nr. 4
    pruefung:
      - tests/grundstil.test.js "[Grundstil·Rot-Beweis] ein Erscheinungsbild kann den Schutz-Stil weder tragen noch seine Selektoren setzen"
  - aussage: >-
      Der Kern findet die Übernahme aus der früheren App, das ganze Depot, das Vorlagen-Zertifikat und die Bedingung einer Vereinbarung an der Rolle, die das Format-Modul nennt; ohne Rolle
      oder mit zwei gleichen gibt es den Weg nicht, und ein solches Rezept wird nicht gebaut.
    zustand: erfuellt
    herkunft: U2-ADR-059, Nachtrag 24.12.2026 Nr. 1, 2
    pruefung:
      - tests/format-roles.test.js "[Roles·Invented module] another name and another mark work the same without a change in the kernel"
      - tests/format-roles.test.js "[Roles·Red] without the role or with the same role twice there is no way in and no guess"
      - tests/format-roles.test.js "[Roles·Build] a product does not build when a role is missing or named twice"
      - tests/format-roles.test.js "[Roles·Agreement] the condition carries the name of the module; under another name it works the same, without the module nothing goes out silently"
```
