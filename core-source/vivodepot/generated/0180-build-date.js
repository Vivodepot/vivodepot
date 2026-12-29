// BUILD_DATUM — Stand der ausgelieferten App (ISO „JJJJ-MM-TT"). Rein lokal genutzt: aus
// ihm rechnet die App, ob die Version schon älter ist (Schwelle ~6 Monate) und einen ruhigen
// Hinweis zeigt. KEIN Netz-Zugriff, kein Auto-Update — der Hinweis ist nur ein Lese-Hinweis.
// ⚠ B1-Nachbesserung (16.07.2026, Fund 1): war 7 Tage veraltet (2026-07-09), obwohl
// SCHALEN_STAND zwischenzeitlich zweimal hochgezählt wurde (v68, v69) — die beiden
// Konstanten waren nie aneinander gebunden. Jetzt erzwungen: tests/build-datum-lockstep.test.js
// vergleicht diese Zeile gegen die vorige Commit-Fassung und schlägt fehl, wenn SCHALEN_STAND
// sich geändert hat, ohne dass BUILD_DATUM ebenfalls angefasst wurde. IMMER gemeinsam bumpen.
const BUILD_DATUM = '2026-12-29';
