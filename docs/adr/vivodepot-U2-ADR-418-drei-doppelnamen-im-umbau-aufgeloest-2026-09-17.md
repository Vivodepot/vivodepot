# U2-ADR-418: Drei Doppelnamen im Umbau aufgelöst — Vorlage, felder, Bereich

**Status:** Angenommen
**Datum:** 17.09.2026
**Kategorie:** VOKABULAR, DOKUMENTATION, AUSSENTEXT
**Linie:** U2
**Status heute:** gilt — Klärung, keine Code-Änderung.

---

## Kontext

An einem einzigen Tag entstanden im laufenden Umbau (Bereiche und weitere Register verlassen
den Kern, werden zu einzeln ladbaren Templates, ein Produkt wird zur Auswahl) drei getrennte
Verwechslungsfälle — nicht drei ähnliche Wörter, sondern DASSELBE Wort für zwei verschiedene
Gegenstände. Jeder einzelne kostete eine Rückfrage, bevor ein Außentext oder eine ADR ihn
unbemerkt in Umlauf brachte. Drei Doppelnamen an einer Stelle, am selben Tag, sind kein Zufall,
sondern ein Symptom derselben Ursache: die Umbau-Vokabel (Gerüst/Modul/Template/Produkt) trifft
auf gewachsene, vorbestehende Begriffe, die dieselben Silben schon anders besetzt hatten.

Dieses ADR entscheidet nichts Neues am Code. Es hält fest, welches Wort an welcher Stelle
welchen Gegenstand meint, damit die nächsten zwei Sitzungen nicht denselben Streit noch einmal
führen.

## Entscheidung

### 1 · „Vorlage" / „Template" — zwei Gegenstände, zwei Wörter

| Gegenstand | Code-Fundstelle | Wort in Prosa/Außentext |
|---|---|---|
| Neue Feld-DEFINITIONEN, die ins Depot einwandern (z. B. Pro-Notfallmappe) | `AB_WERK_VORLAGEN_QUELLEN`, `modulTyp:'vorlage'` | „Feld-Bausatz" / „Feld-Bereitsteller" — NICHT „Vorlage", NICHT „Template" |
| Die vier signierten amtlichen Dokumente (Vorsorgevollmacht, Patientenverfügung, Betreuungsverfügung, Organspende) | `STANDARD_VORLAGEN` | „Basistemplate" (vorbestehender Code-Begriff, U2-ADR-039/040) ODER „die vier amtlichen Dokumente" in reiner Bürger-Prosa — NICHT „Vorlage" (verboten in Außentexten) |
| Thema/Berufsstand, ergänzt ein Modul, steht nie allein (die neue Umbau-Bedeutung) | — | „Template" |

**Auflage:** Wo „Basistemplate" und das neue Template-Konzept (Thema/Berufsstand) in derselben
ADR oder demselben Text vorkommen können, steht ein Trennsatz — z. B. „Basistemplate bezeichnet
hier das signierte Dokumentformular, nicht das Template-Konzept der Gerüst-Architektur."

### 2 · `felder` — drei Bedeutungen, eine bleibt unantastbar

Eine Umbenennung wurde geprüft und verworfen (Messung vom 17.09.2026): `felder` ist im
Trust-1b-Weg wörtlich Teil dessen, was ein Drittanbieter signiert
(`tests/trust-1b-template-signatur.test.js:28`) — jede Umbenennung dort bricht jede
bestehende Signatur. Namen statt Umbenennen:

| Bedeutung | Fundstelle | Bleibt |
|---|---|---|
| Neue Feld-DEFINITIONEN (signatur-gebunden, UNANTASTBAR) | `AB_WERK_VORLAGEN_QUELLEN.felder`, Trust-1b-JWS-Nutzlast | `felder` — nicht umbenennbar, solange Bestandssignaturen gelten |
| VERWEISE auf bestehende Felder (Prüftermine u. a.) | `STANDARD_VORLAGEN.felder`, `BAUSTEINE.felder` | `felder` — konsistente Mehrheits-Konvention |
| Materialisierte Feld-Definitions-Struktur INNERHALB eines registrierten Sektors (~30 Fundstellen, weder Eingang noch Verweis) | `SEKTOR_BY_ID[id].sektionen[].felder[]` | `felder` — dritte, bisher unbenannte Bedeutung, hier erstmals benannt, nicht aufgelöst |

**Folgeposten, nicht Teil dieser Entscheidung:** ein Wächter, der eine VIERTE, neue Verwendung
von `felder` auffallen läßt, statt sie unbemerkt hinzuzufügen.

### 3 · „Bereich" — die Achse und die dreizehn Themen sind nicht dasselbe

| Gegenstand | Beispielwerte | Einordnung | Wort in Außentexten |
|---|---|---|---|
| Die Achse privat/Pro/anderes Produkt | privat, Pro, nn | Modul-Achse (Datendomäne, neben Sprache/Rechtsraum/Branding) | „Bereich" bleibt erlaubt — allein hierfür |
| Die dreizehn Themen im Kern (`BEREICH_IDS_EINGEBAUT`) | Gesundheit, Finanzen, Wohnen, Mobilität, … | Template (Thema, ergänzt ein Modul, steht nie allein) | beim Namen nennen (Gesundheit, Finanzen, …) oder „Template" — NICHT „Bereich" |

**Auflage, ab sofort durchzusetzen:** In jedem Außentext, der nach diesem ADR entsteht, steht
„Bereich" ausschließlich für die privat/Pro/nn-Achse. Für die dreizehn Themen wird der Name
verwendet oder „Template" — nie „Bereich". Ein Text, der „Bereich" für eines der dreizehn Themen
benutzt, gilt als vor diesem ADR entstanden und wird beim nächsten Durchgang nachgezogen, nicht
als Vorbild übernommen.

## Konformität

```konformitaet
aussage:   „Bereich" wird in neu entstehenden Außentexten nur für die privat/Pro/nn-Achse
           verwendet, nie für eines der dreizehn Themen.
zustand:   nicht-prüfbar
grund:     Wortwahl in Prosa ist keiner mechanischen Prüfung zugänglich — durchgesetzt über
           eine Durchsicht der Wortwahl in diesem Umbau (jede entstehende ADR und jeder
           Außentext wird vor dem Erscheinen durchgesehen, s. Kontext), nicht über einen Test.
```

## Was NICHT Teil dieser Entscheidung ist

Die Umbenennung von `felder` selbst (verworfen, s. o.) · der Wächter gegen eine vierte
`felder`-Bedeutung (Folgeposten, nicht hier gebaut) · ob der Signier-/Ausgabebetrieb öffentlich
liegen soll (Geschäftsmodell, anderer Strang) · jede einzelne bestehende ADR/jeder bestehende
Außentext, der eines der drei Wörter schon falsch verwendet — die werden einzeln nachgezogen,
nicht durch dieses ADR rückwirkend korrigiert.

---

*Vivodepot GmbH · Berlin · 17.09.2026*
