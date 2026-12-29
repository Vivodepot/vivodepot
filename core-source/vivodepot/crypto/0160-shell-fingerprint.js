// Nach jedem Hochzählen die zwei Erzeuger mitlaufen lassen, sonst tragen ihre Dateien den alten Stand:
// node tools/build-standzahlen.js schreibt STANDARDS.md, node tools/faktenbasis-erzeugen.js --ohne-suite
// schreibt docs/faktenbasis.md. landung-vorbereiten fährt beide mit.
/* Die volle Versionsnummer, wie sie jede Anzeige zeigt (Befund VERSION-OHNE-FASSUNGSNUMMER, 21.11.2026): der öffentliche
   Name plus die Fassung, „v1.0.1072“. Support braucht die Nummer, die die Person vorliest. Jede Anzeige nimmt diese
   Funktion, nie BUILD_VERSION allein; tests/version-mit-fassungsnummer.test.js hält das. */
/* Fingerabdruck der laufenden Schale (14.12.2026, Befund SCHALE-OHNE-INTEGRITAETSNACHWEIS, entschieden 24.11.2026): der SHA-256 genau der
   Bytes, aus denen der Service Worker diese Seite bedient (sein Speicher, Schlüssel Adresse ohne Anhang). Bei mehreren Speichern zählt der
   älteste: der bedienende, solange ein neuer wartet. Ohne Speicher (als Datei, vor dem ersten Ablegen) bleibt der Satz „nur gehostet“.
   Zu vergleichen mit SECURITY.md, „Fingerabdruck je Fassung“. Probe: tests/mit-modul/schale-ohne-integritaetsnachweis.test.js. */
/* Fingerabdruck der laufenden Schale (14.12.2026, Befund SCHALE-OHNE-INTEGRITAETSNACHWEIS): SHA-256 der Bytes, die der Service Worker
   für diese Adresse ausliefert (erster passender Speicher vivodepot-shell-* in Anlegereihenfolge, also der der bedienenden Schale).
   Die Seite meldet den Wert selbst: gegen eine absichtlich veränderte Schale schützt das nicht, die zeigt jeden gewünschten Wert.
   Die Anzeige macht unbeabsichtigte Abweichungen sichtbar und erlaubt den Vergleich mit der Zeile des Produkts (nicht der Zeile
   „kern“) in der Tabelle „Fingerabdruck je Fassung“ in SECURITY.md. Ohne Service Worker (Datei, Bau ohne Vorbau) bleibt der Satz
   „nur in der gehosteten Anwendung“ stehen. Probe: tests/mit-modul/schale-ohne-integritaetsnachweis.test.js. */
async function _schaleFingerabdruck() {
  if (typeof caches === 'undefined' || !(window.crypto && crypto.subtle) || _istDateiHerkunft()) return null;
  for (const n of await caches.keys()) {
    if (n.indexOf('vivodepot-shell-') !== 0) continue;
    const r = await (await caches.open(n)).match(location.origin + location.pathname, { ignoreSearch: true });
    if (r) return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer())), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return null;
}
