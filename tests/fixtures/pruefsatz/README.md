# Prüfstoff für den Prüfsatz

Erfundene Prüfsätze (`*.jws`) mit einer erfundenen Produktdatei (`*.html`) und ein öffentlicher Prüfanker
(`anker/pruefstoff-anker.public.jwk.json`, nur `kty`, `crv`, `x`). Kein privater Schlüssel, keine echten Produkte,
Fassung `v1.0.9001`. `gueltig/` besteht die Prüfung; jede Datei in `ungueltig/` scheitert aus dem Grund, den ihr
Name sagt. Ein Fall ohne `.html` prüft nur die Kette.

Benutzt von `tools/pruefsatz-pruefen.js` (Selbsttest ohne Argument) und `tests/pruefsatz-pruefen.test.js`.
