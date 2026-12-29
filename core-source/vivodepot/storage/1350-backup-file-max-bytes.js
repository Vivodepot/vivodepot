/* Die Grenze einer Depot-Datei (Sicherung): Ein Anhang im Depot wird zweimal Base64-kodiert (im Inhalt, dann das Chiffrat im Umschlag),
   dazu die Hülle; die größte zulässige Depot-Datei liegt darunter (Rechnung: tests/sicherung-probe-oeffnen.test.js [Sicherung·Probe·Größe]).
   EINE Quelle: sicherungDateiZuGross, der PDF-Anhang-Leser und die Lese-App (erzeugte Region LESE-GRENZEN, tools/lese-fassung-schreiben.js). */
const SICHERUNG_DATEI_MAX_BYTES = MAPPE_GESAMT_HARTE_GRENZE_BYTES * 2;
/* Eine gewählte Datei ist fremde Eingabe. Über der doppelten Depot-Obergrenze liegt keine Sicherung: Selbst bei zweifachem Base64
   (Anhang im Inhalt, Chiffrat im Umschlag) ist die größte zulässige Datei kleiner. Die Probe rechnet das nach. */
function sicherungDateiZuGross(datei) {
  return datei.size > SICHERUNG_DATEI_MAX_BYTES;
}
