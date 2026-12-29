/* CODE-LISTEN:BEGIN — generierter Bereich (tools/build-code-listen.js); Quellen: code-listen/<systemId>.json */
/* CODE-LISTEN (Paket 3) — öffentliche Daten, KEINE Krypto. In der Quelle leer: die Listen und die Begriffe fremder Code-Systeme stehen
   in Inhalts-Modulen (tools/inhalt-module/), erzeugt aus code-listen/ (`node tools/build-code-listen.js`). */
/* CODE-LISTEN:END */
/* Angemeldet werden die Listen und die Begriffe fremder Code-Systeme aus den Inhalts-Modulen, innerhalb des Kern-Verschlusses (U2-ADR-494). */
for (const l of inhaltAusModul('code-listen', 'liste')) codeListeAnmelden(l.systemId, l);
for (const b of inhaltAusModul('terminologie-begriffe', 'liste')) registerTerminology(b);
// @vd-kern-verschluss-ende — Marker für tests/load-kern.js: EXPORT_HOOK und die Codelisten-
// Blöcke laufen INNERHALB dieses Gültigkeitsbereichs (vor der schließenden Klammer), sonst
// sähen sie keinen der eingeschlossenen Namen. Nicht umbenennen, ohne load-kern.js nachzuziehen.
