// SCHALEN_STAND — die geladene Schalen-Generation, IM LOCKSTEP mit `CACHE` in sw.js zu bumpen.
// Sie trägt SCHON JETZT, nicht erst beim Release: lädt der SW eine alte Schale
// aus, zeigt der Fuß-Stempel den ALTEN Stand — der SW-Cache-Stale-Fehler wird in einer Sekunde
// sichtbar (mehrfach am 12./13.07. aufgetreten). Zusammen mit dem live gelesenen SW-Cache-Namen
// beantwortet der Stempel: welche Bytes sind geladen (SCHALEN_STAND) und was hält der SW (SW-Cache).
const SCHALEN_STAND = 'v1121';   // ⚠ mit sw.js CACHE gemeinsam hochzählen — v1121 (Zug zug-v1121-l4-2026-12-29): Gleichlautende Angaben mit Codes werden beim Importieren und Zusammenführen ohne Frage vereint. Vorige: v1120 (Zug zug-hoch-l4-2026-12-28): Berichtigungen an Speichern, Import, Zusammenführen und Weitergabe, rote Speicheranzeige ohne Sicherungskopie.
