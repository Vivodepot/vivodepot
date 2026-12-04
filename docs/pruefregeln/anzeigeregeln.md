# Anzeigeregeln für Vorlagen

Fassung 1 · Stand 2026-11-28 · maschinenlesbar: [anzeigeregeln.json](anzeigeregeln.json), Schema: [anzeigeregeln-schema.json](anzeigeregeln-schema.json) · Prüfregeln: [pruefregeln.md](pruefregeln.md)

Vorlagen verschiedener Herausgeber werden gleich geprüft und gleich angezeigt. Die Reihenfolge folgt dem Anlass und dem Namen des Herausgebers, nicht der Herkunft.

Maßstab ist die Bürger-App: Jede Regel nennt die Stelle der App, die sie umsetzt. Weicht die App ab, gilt die App, und diese Datei wird nachgezogen.

**Geltung:** Listen, in denen Vorlagen verschiedener Herausgeber nebeneinander stehen: die Übersicht der Vorlagen in den Einstellungen, die eingelesenen Vorlagen eines Bereichs, das Vorsorge-Regal und die Blätter für Angehörige (Suche und Ausgang nach Anlass).

## Regeln

| Kennung | Regel | Stelle in der App |
|---|---|---|
| `anzeige.gleiche-pruefung` | Jede Vorlage durchläuft dieselbe Prüfung, gleich von wem sie kommt. Die Regeln dazu stehen in pruefregeln.json. | `pruefregeln.json` |
| `anzeige.gleiche-anzeige` | In der Übersicht der Vorlagen steht jede Vorlage mit denselben Angaben da: Titel, Herausgeber, Datum, Zahl der Felder und, wenn sie zurückgezogen oder abgelaufen ist, dieser Zustand. In den anderen Listen stehen für jede Vorlage dieselben Angaben. Kein Herausgeber bekommt ein Abzeichen oder eine Hervorhebung. Im Vorsorge-Regal trägt eine Vorlage, die die Person selbst geladen hat, ein Zeichen für diese Herkunft. Herkunftszeichen sind keine Rangfolge. Wie eine Prüfstufe angezeigt wird, ist in U2-ADR-499 entschieden; bis zum Bau zeigt die App in der Liste der Erweiterungen an einer anerkannten Kette „geprüft (Rolle)“. | `importierteVorlagenUebersicht` |
| `anzeige.nach-anlass` | Vorlagen stehen nach Anlass geordnet, alphabetisch nach dem Namen des Anlasses. Anlass ist der Bereich, für den eine Vorlage gilt, bei Blättern für Angehörige das Blatt selbst, im Vorsorge-Regal das Dokument der Karte. Trägt ein Modul eine Reihenfolge für seine eigenen Dokumente, stehen diese vorn in dieser Reihenfolge; nach Anlass geordnet wird, was keine Reihenfolge trägt. In der Suche geht die Nähe zum Suchwort vor, im Ausgang nach Anlass die Zahl der eigenen Angaben; bei Gleichstand gilt diese Reihenfolge. | `vorlagenAnzeigeOrdnen` |
| `anzeige.herausgeber-alphabetisch` | Innerhalb eines Anlasses stehen die Herausgeber alphabetisch nach ihrem Namen, bei Blättern für Angehörige nach ihrer Herkunftskennung, ohne Unterschied von Groß- und Kleinschreibung und Akzenten. Vivodepot, mitgelieferte Vorlagen und Partner haben keinen Vorrang. Bei gleichem Namen bleibt die bisherige Reihenfolge. | `vorlagenAnzeigeOrdnen` |
| `anzeige.ablehnungsgrund-offen` | Fällt eine Erweiterung beim Öffnen aus oder wird ein Blatt für Angehörige nicht übernommen, steht der Grund in den Einstellungen dabei, mit Art und Grund. Beim Einlesen nennt die App den Grund. Unter Art und Grund steht in pruefregeln.json die passende Regel, sonst unter dem Grund bei den allgemeinen Regeln; für Gründe einzelner Blätter gilt dort die allgemeine Regel zum teilweise Verworfenen. | `ablehnungsgrundSatz` |

**Grenzen:** Die Reihenfolge gilt für die Anzeige. Wo zwei Blätter für Angehörige dieselbe Kennung tragen, gilt weiter die Regel der Prüfung: Ein mitgeliefertes Blatt wird nur durch ein Blatt mit geprüfter Signatur ersetzt.
