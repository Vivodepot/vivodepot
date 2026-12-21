# U2-ADR-043-Nachtrag — Die Empfängerdatei trägt keinen Magic-Kopf mehr

**Status:** Angenommen (18.12.2026)
**Datum:** 2026-12-18
**Bezug:** U2-ADR-043 (Magic Bytes `VIVODEPOT` + Versions-Byte), U2-ADR-156-Nachtrag vom selben Tag (Empfängerdatei als JWE),
U2-ADR-090 §3 (Benennung von Nachträgen)
**Linie:** U2

**Status heute:** gilt. Die Belege stehen im `konformitaet`-Block des U2-ADR-156-Nachtrags vom selben Tag.

---

## Anlass

Die Empfängerdatei eines Empfängerkreises ist seit dem 18.12.2026 eine JWE in kompakter Form (RFC 7516). Ein vorangestellter Kopf
`VIVODEPOT` machte sie für jede JOSE-Bibliothek unlesbar.

## Entscheidung

1. Die Empfängerdatei wird ohne Magic-Kopf geschrieben. Erkannt wird sie an ihrer Form (fünf Teile, geschlossener Kopf mit
   `typ: vivodepot-empfaenger+jwe`), nicht an einer Endung.
2. Die Depot-Datei `.vivodepot` und alle anderen Dateien aus U2-ADR-043 tragen den Kopf weiter.
3. Eine ältere Empfängerdatei mit Kopf öffnet weiter wie bisher.

## Konformität

```yaml
konformitaet:
  - aussage: >-
      Die Empfängerdatei beginnt nicht mit VIVODEPOT; eine ältere mit Kopf öffnet weiter.
    zustand: erfuellt
    herkunft: U2-ADR-043-Nachtrag Empfängerdatei als JWE (18.12.2026)
    pruefung:
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·Rundlauf]"
      - tests/empfaenger-datei-jwe.test.js "[Empfänger-JWE·Alt]"
```
