// Nachtrag (Gesamtumbau 08.08.2026, Zug 2) — die Funktionsprobe läuft NEBENHER, blockiert den
// ersten Render nicht (fire-and-forget, wie persistAnfragen()). Bestätigt sie einen funktionsunfähigen
// Speicher, erfährt die Nutzerin das VOR der ersten Eingabe, einmal, mit dem konkreten Ausweg (Datei)
// — kein stiller Moduswechsel. Nur relevant, solange noch nichts eingetragen ist: sobald ein
// Depot existiert, trägt der vierte Statuszustand (Stück 5) denselben Zweck bei einem echten
// Schreibversuch — diese Meldung wäre dann nur noch eine Doppelung desselben Sachverhalts.
function internSpeicherProbeStarten() {
  // Auftrag (12.09.2026): `file://` startet die Probe jetzt MIT — vorher lief sie dort
  // nie an, s. Kopf-Kommentar an internerSpeicherModus()/internSpeicherFunktionsprobe().
  if (!hatIndexedDB()) return;
  internSpeicherFunktionsprobe().then((funktioniert) => {
    if (funktioniert === false && !data) {
      // Hinweis im Fluss statt Toast (Browserlauf 13.10.2026, 390 px: das Toast überlagerte Inhalt und verschwand von selbst). Der Hinweis
      // bleibt stehen, bis die Seite neu geladen wird, und steht auch auf dem Willkommensschirm, wenn der noch nicht gerendert war.
      _internSpeicherHinweisSichtbar = true;
      try { const el = document.getElementById('w-speicher-hinweis'); if (el) el.hidden = false; } catch (_) {}
    }
  }).catch(() => {});
}
